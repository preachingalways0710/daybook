// Calendar subscriptions: Google / Apple / any iCal (.ics) address, shown read-only
// in the Calendar next to the to-dos.
//
// Each subscription is a synced `feed` record {title, url, color}, private to its owner.
// Browsers can't read Google's or Apple's .ics files directly, so the server fetches them
// (api ical&id=<feed id>, cached 10 minutes there). The text is kept on the device too
// (IndexedDB meta 'ics:<id>'), so events still show offline.

import * as S from './store.js';
import * as Y from './sync.js';
import { addEventSource } from './calendar.js';

const FRESH = 15 * 60000;
const cache = new Map();   // feedId -> { at, events }
let onChange = () => {};

export const feeds = () => S.list('feed').sort((a, b) => a.order - b.order);

// ---------- parsing ----------
const unesc = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
function tzOffset(tz, ms) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
    return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms;
  } catch { return null; }
}
// "20261216" / "20261216T090000" / "...Z", with params {VALUE, TZID} -> { ms, allDay }
function parseDate(v, params) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/); if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h || params.VALUE === 'DATE') return { ms: new Date(+y, mo - 1, +d, 0, 0).getTime(), allDay: true };
  if (z) return { ms: Date.UTC(+y, mo - 1, +d, +h, +mi, +(s || 0)), allDay: false };
  if (params.TZID) {
    const guess = Date.UTC(+y, mo - 1, +d, +h, +mi, +(s || 0)), off = tzOffset(params.TZID.replace(/^"|"$/g, ''), guess);
    if (off !== null) return { ms: guess - off, allDay: false };
  }
  return { ms: new Date(+y, mo - 1, +d, +h, +mi, +(s || 0)).getTime(), allDay: false };
}
export function parseICS(text) {
  const lines = text.replace(/\r\n[ \t]|\n[ \t]/g, '').split(/\r?\n/);
  const out = []; let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = { exdates: new Set() }; continue; }
    if (line === 'END:VEVENT') { if (ev && ev.start && ev.status !== 'CANCELLED') out.push(ev); ev = null; continue; }
    if (!ev) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const [name, ...ps] = line.slice(0, i).split(';'), val = line.slice(i + 1);
    const params = Object.fromEntries(ps.map(p => { const j = p.indexOf('='); return [p.slice(0, j).toUpperCase(), p.slice(j + 1)]; }));
    switch (name.toUpperCase()) {
      case 'SUMMARY': ev.title = unesc(val); break;
      case 'UID': ev.uid = val; break;
      case 'STATUS': ev.status = val.toUpperCase(); break;
      case 'DTSTART': ev.start = parseDate(val, params); break;
      case 'DTEND': ev.end = parseDate(val, params); break;
      case 'RRULE': ev.rrule = Object.fromEntries(val.split(';').map(p => p.split('='))); break;
      case 'EXDATE': for (const v of val.split(',')) { const d = parseDate(v, params); if (d) ev.exdates.add(dayOf(d.ms)); } break;
      case 'RECURRENCE-ID': ev.recurrenceId = parseDate(val, params); break;
    }
  }
  // A changed occurrence of a repeating event replaces that day of the series.
  const byUid = new Map(out.filter(e => e.rrule && e.uid).map(e => [e.uid, e]));
  for (const e of out) if (e.recurrenceId && byUid.has(e.uid)) byUid.get(e.uid).exdates.add(dayOf(e.recurrenceId.ms));
  return out;
}

// ---------- repeating events ----------
const dayOf = ms => S.iso(new Date(ms));
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
function nthWeekday(y, m, n, wd) {   // n = 1..5 or -1..-5
  if (n > 0) { const first = new Date(y, m, 1).getDay(); const d = 1 + ((wd - first + 7) % 7) + (n - 1) * 7; return d <= new Date(y, m + 1, 0).getDate() ? d : null; }
  const lastD = new Date(y, m + 1, 0).getDate(), last = new Date(y, m, lastD).getDay(); const d = lastD - ((last - wd + 7) % 7) + (n + 1) * 7; return d >= 1 ? d : null;
}
// Start times of an event's occurrences that begin on or before `toMs`.
function occurrences(ev, toMs) {
  const s = new Date(ev.start.ms), r = ev.rrule;
  if (!r) return [ev.start.ms];
  const freq = r.FREQ, every = Math.max(1, +(r.INTERVAL || 1)), count = r.COUNT ? +r.COUNT : Infinity;
  const until = r.UNTIL ? parseDate(r.UNTIL, {}).ms + (r.UNTIL.length === 8 ? 86399999 : 0) : Infinity;
  const end = Math.min(toMs, until);
  const at = (y, m, d) => new Date(y, m, d, s.getHours(), s.getMinutes(), s.getSeconds()).getTime();
  const out = []; let n = 0;
  const take = ms => { if (ms < ev.start.ms || n >= count) return; n++; if (ms <= end) out.push(ms); };
  const byday = (r.BYDAY || '').split(',').filter(Boolean).map(x => { const m = x.match(/^([+-]?\d)?(SU|MO|TU|WE|TH|FR|SA)$/); return m ? { n: m[1] ? +m[1] : 0, wd: WD[m[2]] } : null; }).filter(Boolean);
  const bymd = (r.BYMONTHDAY || '').split(',').filter(Boolean).map(Number);
  for (let i = 0; i < 5000 && n < count; i++) {
    if (freq === 'DAILY') { const ms = at(s.getFullYear(), s.getMonth(), s.getDate() + i * every); if (ms > end) break; take(ms); }
    else if (freq === 'WEEKLY') {
      const wk = new Date(s.getFullYear(), s.getMonth(), s.getDate() - s.getDay() + i * 7 * every);
      if (at(wk.getFullYear(), wk.getMonth(), wk.getDate()) > end) break;
      const wds = byday.length ? byday.map(b => b.wd).sort() : [s.getDay()];
      for (const wd of wds) take(at(wk.getFullYear(), wk.getMonth(), wk.getDate() + wd));
    } else if (freq === 'MONTHLY') {
      const y = s.getFullYear(), m = s.getMonth() + i * every;
      if (at(y, m, 1) > end) break;
      const ds = byday.length ? byday.map(b => nthWeekday(new Date(y, m, 1).getFullYear(), new Date(y, m, 1).getMonth(), b.n || 1, b.wd))
        : (bymd.length ? bymd : [s.getDate()]).map(d => d < 0 ? new Date(y, m + 1, d + 1).getDate() : d <= new Date(y, m + 1, 0).getDate() ? d : null);
      for (const d of ds.filter(Boolean).sort((a, b) => a - b)) take(at(y, m, d));
    } else if (freq === 'YEARLY') {
      const y = s.getFullYear() + i * every; if (at(y, 0, 1) > end) break;
      if (new Date(y, s.getMonth(), s.getDate()).getMonth() === s.getMonth()) take(at(y, s.getMonth(), s.getDate()));
    } else break;
  }
  return out.filter(ms => !ev.exdates.has(dayOf(ms)));
}

const fmtTime = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function eventsIn(feed, a, b) {
  const c = cache.get(feed.id); if (!c) return [];
  const fromMs = new Date(a + 'T00:00:00').getTime(), toMs = new Date(b + 'T23:59:59').getTime();
  const out = [];
  for (const ev of c.events) {
    const len = ev.end ? Math.max(0, ev.end.ms - ev.start.ms) : 0;
    for (const ms of occurrences(ev, toMs)) {
      if (ms + len < fromMs) continue;
      if (ev.start.allDay) {   // all-day, maybe several days (DTEND is the day after)
        const span = Math.max(1, Math.min(31, Math.round(len / 86400000)));
        for (let k = 0; k < span; k++) { const d = S.addDays(dayOf(ms), k); if (d >= a && d <= b) out.push({ date: d, title: ev.title || 'Event', color: feed.color, cal: feed.title || '' }); }
      } else { const d = dayOf(ms); if (d >= a && d <= b) out.push({ date: d, title: ev.title || 'Event', time: fmtTime(ms), at: ms, endAt: ms + len, color: feed.color, cal: feed.title || '' }); }
    }
  }
  return out;
}

// ---------- loading ----------
const busy = new Set();
async function load(feed, force) {
  if (busy.has(feed.id)) return; busy.add(feed.id);
  try { await loadNow(feed, force); } finally { busy.delete(feed.id); }
}
async function loadNow(feed, force) {
  let c = cache.get(feed.id);
  if (!c) { const m = await S.getMeta('ics:' + feed.id).catch(() => null); if (m && m.text) { c = { at: m.at, url: m.url, events: parseICS(m.text) }; cache.set(feed.id, c); onChange(); } }
  if (!force && c && c.url === feed.url && Date.now() - c.at < FRESH) return;
  if (!Y.user() || feed._dirty) return;   // the server needs the feed record first
  try {
    const text = await Y.icalText(feed.id);
    // No name typed when it was added: use the calendar's own name from the file.
    if (feed.autoTitle) {
      const m = text.match(/^X-WR-CALNAME:(.*)$/m), name = m ? unesc(m[1].trim()) : '';
      const cur = S.get(feed.id);
      if (cur && cur.autoTitle) S.update(feed.id, { title: name || cur.title, autoTitle: false });
    }
    cache.set(feed.id, { at: Date.now(), url: feed.url, events: parseICS(text), error: '' });
    S.setMeta('ics:' + feed.id, { at: Date.now(), url: feed.url, text }).catch(() => {});
  } catch (err) { cache.set(feed.id, { ...(c || { events: [] }), at: Date.now(), error: err.message }); }
  onChange();
}
export const feedError = id => cache.get(id)?.error || '';
export const feedCount = id => cache.get(id)?.events.length ?? null;
export function refreshFeeds(force = false) { for (const f of feeds()) load(f, force); }

export function initFeeds(changed) {
  onChange = changed;
  addEventSource((a, b) => feeds().flatMap(f => { load(f); return eventsIn(f, a, b); }));
}
