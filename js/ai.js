// AI inside Daybook (Settings › Features › AI assistant, off by default).
//
// You paste your own key in Settings › AI: Groq (free), Claude or OpenAI. The key stays on
// your Daybook server (api/ai.php), never in the app, so people you share projects with
// can't see it. Three helpers use it, and none of them changes anything without your OK:
//   • Ramble (Inbox): type, or tap Record and talk, everything on your mind; the AI drafts
//     to-dos, you tick the ones to keep, edit titles, then Add. Recordings are turned into
//     text by Whisper (Groq free, or OpenAI) on the server and are not kept.
//   • Brief (Today): a short morning summary and a suggested top 3. Read-only.
//   • Organize › Ask AI: suggestions (move to today, someday, a project…) asked one at a
//     time in the usual Organize panel, each with Yes / Skip.
import * as S from './store.js';
import * as Y from './sync.js';

let C = null;   // from app.js: esc, I, toast, render, feat, fmtDate
export function initAI(ctx) { C = ctx; }

export const PROVIDERS = {
  groq: { name: 'Groq', note: 'Free. Fast open models (GPT-OSS 120B). No credit card.', keys: 'https://console.groq.com/keys', prefix: 'gsk_' },
  claude: { name: 'Claude', note: 'Paid by use. Claude Haiku costs about a cent for a day of use.', keys: 'https://console.anthropic.com/settings/keys', prefix: 'sk-ant-' },
  openai: { name: 'OpenAI', note: 'Paid by use (ChatGPT’s maker). GPT-4.1 mini.', keys: 'https://platform.openai.com/api-keys', prefix: 'sk-' },
};

// Status (never the key itself) is cached on the device so the + hold and the Ramble button
// work right away on every device, also offline. A saved key turns the add-on on for every
// device of that person unless it was switched off there (see feat() in app.js).
const ST_KEY = 'daybook.ai.st';
let st = (() => { try { return JSON.parse(localStorage.getItem(ST_KEY)); } catch { return null; } })(), fresh = false;
let loading = false, pick = null, busy = '', err = '';
export const hasKey = () => !!st?.hasKey;
export const ready = () => !!(C?.feat('ai') && Y.configured() && Y.user() && st?.hasKey);
export async function load(force) {
  if (!Y.configured() || !Y.user() || (loading && !force)) return;
  loading = true;
  const was = JSON.stringify(st);
  try { st = await Y.ai(); fresh = true; localStorage.setItem(ST_KEY, JSON.stringify(st)); } catch (e) { st = st || { provider: 'groq', hasKey: false }; }
  loading = false;
  if (force || JSON.stringify(st) !== was) C.render();
}

async function run(system, prompt, json = true) {
  const { text } = await Y.ai({ do: 'run', system, prompt, json });
  if (!json) return text;
  const m = text.match(/\{[\s\S]*\}/);
  try { return JSON.parse(m ? m[0] : text); } catch { throw new Error('The AI answered in a way Daybook couldn’t read. Try again.'); }
}

// ---------- Settings › AI ----------
// What the AI section on the Settings screen shows: { status, body }, or '' when the add-on is off.
export function settingsCard() {
  if (!C.feat('ai')) return '';
  const e = C.esc;
  if (!Y.configured() || !Y.user()) return { status: 'Needs sync', body: '<p class="muted">Turn on sync first: your AI key is kept on your Daybook server.</p>' };
  if (!st) { load(); return { status: '', body: '<p class="muted small">Loading…</p>' }; }
  if (!fresh) load();
  const p = pick || st.provider || 'groq', P = PROVIDERS[p];
  const same = p === st.provider && st.hasKey;
  return { status: st.hasKey ? (PROVIDERS[st.provider]?.name || 'On') : 'No key yet', body: `
    <p>Connect an AI so Daybook can turn a ramble into to-dos, write your morning brief and help Organize. It only suggests: nothing changes until you say yes.</p>
    <div class="seg ai-prov" role="radiogroup" aria-label="AI provider">${Object.entries(PROVIDERS).map(([k, v]) => `<button type="button" class="btn-small${k === p ? ' primary' : ''}" role="radio" aria-checked="${k === p}" data-act="ai-prov" data-v="${k}">${v.name}${k === 'groq' ? ' (free)' : ''}</button>`).join('')}</div>
    <p class="muted small">${e(P.note)} Get a key at <a href="${P.keys}" target="_blank" rel="noopener">${e(P.keys.replace('https://', ''))}</a>${p === 'groq' ? ' (sign in with Google, then Create API Key)' : ''}.</p>
    ${same ? `<p class="small">Connected to <b>${P.name}</b> with key ending <b>…${e(st.hint)}</b>. ${st.used ? `Used ${st.used}× today.` : ''}</p>` : ''}
    <div class="row"><input type="password" data-ai-key placeholder="${same ? 'Paste a new key to replace it' : `Paste your ${P.name} key (${P.prefix}…)`}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${P.name} API key"></div>
    <details class="small"><summary>Model</summary><div class="row"><input data-ai-model value="${e(p === st.provider ? st.model || '' : '')}" placeholder="${e(p === st.provider ? st.defaultModel : '')}${p === 'groq' && p !== st.provider ? 'openai/gpt-oss-120b' : ''}${p === 'claude' && p !== st.provider ? 'claude-haiku-5-5' : ''}${p === 'openai' && p !== st.provider ? 'gpt-4.1-mini' : ''}" aria-label="Model name" autocapitalize="off" spellcheck="false"></div><p class="muted">Leave empty for the default.</p></details>
    <div class="row"><button class="btn primary" data-act="ai-save"${busy ? ' disabled' : ''}>Save</button>${same ? `<button class="btn" data-act="ai-test"${busy ? ' disabled' : ''}>${busy === 'test' ? 'Testing…' : 'Test'}</button><button class="btn-small" data-act="ai-off">Remove key</button>` : ''}</div>
    ${err ? `<p class="small ai-err" role="alert">${e(err)}</p>` : ''}
    <p class="muted small">Your key is stored only on your Daybook server and is never shown again or shared with people in your shared projects. Each person uses their own key.</p>` };
}

// ---------- Ramble (Inbox) ----------
const ramble = { open: false, text: '', items: null };
export function rambleButton() { return ready() ? `<button class="btn-small" data-act="ai-ramble" aria-expanded="${ramble.open}">Ramble</button>` : ''; }
export function ramblePanel() {
  if (!ramble.open || !ready()) return '';
  const e = C.esc;
  const head = `<div class="org-head"><span class="muted small">Ramble · AI</span><button class="icon-btn" data-act="ai-ramble" aria-label="Close Ramble">${C.I.x}</button></div>`;
  if (!ramble.items) return `<section class="org card ai-card">${head}
    <p class="org-q">${canRecord() ? 'Tap Record and talk, or type,' : 'Type or dictate'} everything on your mind, in English or Portuguese. You’ll see the to-dos before anything is added.</p>
    ${rec.on && !rec.hold ? `<div class="ai-rec" role="status"><span class="ai-rec-dot"></span><b data-ai-rec-time>${fmtSecs(rec.secs)}</b> Listening… <button class="btn-small primary" data-act="ai-rec-stop">Stop</button><button class="btn-small ghost" data-act="ai-rec-cancel">Cancel</button></div>`
      : canRecord() ? `<div class="row"><button class="btn ai-rec-btn" data-act="ai-rec"${busy ? ' disabled' : ''}>${MIC} ${busy === 'listen' ? 'Writing it down…' : 'Record'}</button></div>` : ''}
    <textarea class="ai-text" data-ai-ramble rows="6" placeholder="Need to call Pedro about Sunday, buy diesel, prayer letter due Friday…">${e(ramble.text)}</textarea>
    <div class="row"><button class="btn-small primary" data-act="ai-ramble-go"${busy || rec.on ? ' disabled' : ''}>${busy === 'ramble' ? 'Thinking…' : 'Make to-dos'}</button></div>
    ${err ? `<p class="small ai-err" role="alert">${e(err)}</p>` : ''}</section>`;
  const rows = ramble.items.map((t, i) => `<div class="ai-item"><input type="checkbox" data-ai-keep="${i}"${t.keep ? ' checked' : ''} aria-label="Keep"><div class="ai-item-b"><input class="ai-title" data-ai-title="${i}" value="${e(t.title)}" aria-label="To-do title">
      <span class="muted small">${[whenLabel(t.when), t.deadline ? 'due ' + C.fmtDate(t.deadline) : '', t.projectId ? (S.get(t.projectId)?.title || '') : '', ...(t.tags || []).map(x => '#' + x), t.notes ? '“' + t.notes.slice(0, 60) + '”' : ''].filter(Boolean).map(e).join(' · ') || 'Inbox'}</span></div></div>`).join('');
  const n = ramble.items.filter(t => t.keep).length;
  return `<section class="org card ai-card">${head}${ramble.items.length ? `<p class="org-q">Here’s what I heard. Untick anything you don’t want.</p>${rows}` : '<p class="org-q">I didn’t find any to-dos in that.</p>'}
    <div class="row">${n ? `<button class="btn-small primary" data-act="ai-ramble-add">Add ${n} to-do${n === 1 ? '' : 's'}</button>` : ''}<button class="btn-small" data-act="ai-ramble-back">Back</button><button class="btn-small ghost" data-act="ai-ramble">Cancel</button></div></section>`;
}
// ---------- Record (Ramble) ----------
const MIC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="vertical-align:-3px"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const MAX_SECS = 15 * 60;
const rec = { on: false, secs: 0, mr: null, stream: null, chunks: [], timer: null, cancel: false, hold: false };
const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) && st?.provider !== 'claude';
const fmtSecs = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
async function recStart(hold = false) {
  err = '';
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch {
    err = 'Daybook can’t use the microphone. On iPhone: Settings › Safari › Microphone › Allow (or tap aA › Website Settings).';
    if (hold) { holdUI(null); C.toast(err); } else C.render();
    return false;
  }
  rec.hold = hold;
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t));
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  Object.assign(rec, { on: true, secs: 0, mr, stream, chunks: [], cancel: false });
  mr.ondataavailable = ev => { if (ev.data?.size) rec.chunks.push(ev.data); };
  mr.onstop = () => recDone(new Blob(rec.chunks, { type: (mr.mimeType || type || 'audio/webm') }));
  mr.start(1000);
  rec.timer = setInterval(() => {
    rec.secs++;
    document.querySelectorAll('[data-ai-rec-time]').forEach(t => { t.textContent = fmtSecs(rec.secs); });
    if (rec.secs >= MAX_SECS) recStop();
  }, 1000);
  if (!hold) C.render();
  return true;
}
function recStop(cancel = false) {
  if (!rec.on) return;
  rec.cancel = cancel;
  clearInterval(rec.timer);
  try { rec.mr.state !== 'inactive' && rec.mr.stop(); } catch { recDone(null); }
  rec.stream?.getTracks().forEach(t => t.stop());
  if (rec.hold) holdUI(null);
}
async function recDone(blob) {
  const cancel = rec.cancel, hold = rec.hold;
  Object.assign(rec, { on: false, mr: null, stream: null, chunks: [], timer: null, hold: false });
  if (cancel || !blob || !blob.size) { C.render(); return; }
  if (rec.secs < 1) { if (hold) C.toast('Hold the + a little longer to Ramble'); else { err = 'That was too short. Hold on a moment longer.'; C.render(); } return; }
  // Hold-to-Ramble from the + button: show the result in the Inbox's Ramble panel.
  if (hold) { ramble.open = true; ramble.items = null; err = ''; if (!/^#\/inbox\b/.test(location.hash)) C.go('#/inbox'); }
  busy = 'listen'; C.render();
  try {
    const { text } = await Y.aiAudio(blob);
    busy = '';
    if (!text) { err = 'I couldn’t hear any words. Try again a little closer to the phone.'; C.render(); return; }
    ramble.text = (ramble.text ? ramble.text.trim() + '\n' : '') + text;
    C.render();
    await rambleGo();
  } catch (x) { busy = ''; err = x.message; C.render(); }
}

// ---------- Hold + to Ramble (like a WhatsApp voice message) ----------
// Tap + : new to-do, as always. Hold + : record. Let go to send, slide left to cancel,
// slide up to lock (then Send / Cancel buttons, hands free). Dragging + without holding
// still places a to-do in the list (magic plus, js/polish.js), which yields while recording.
const HOLD_MS = 380;
let hold = null;   // { id, x, y, timer, rec: bool, locked: bool }
export function initHoldToRamble() {
  // Check the server once signed in, and again when the app comes back to the front.
  const refresh = () => { if (Y.user()) load(); };
  setTimeout(refresh, 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !fresh) refresh(); });
  document.addEventListener('pointerdown', e => {
    const fab = e.target.closest?.('#main .fab');
    if (!fab || e.button > 0 || rec.on || busy) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, rec: false, locked: false, tol: e.pointerType === 'touch' ? 18 : 10 };
    hold.timer = setTimeout(async () => {
      if (!hold) return;
      // Held, but Ramble can't record here: say why instead of doing nothing.
      const why = !Y.configured() || !Y.user() ? 'Sign in to sync first to use Ramble.'
        : !st?.hasKey ? 'To Ramble, add your free Groq key in Settings › AI.'
        : !C.feat('ai') ? 'Turn on AI assistant in Settings › Features to Ramble.'
        : st.provider === 'claude' ? 'Claude can’t listen to recordings. Use a Groq key in Settings › AI to Ramble by voice.'
        : !canRecord() ? 'This browser can’t record audio. Use Ramble on the Inbox and the keyboard’s mic.' : '';
      if (why) { hold.blocked = true; document.body.classList.add('ai-holding'); swallowClick(); C.toast(why); if (!fresh) load(); return; }
      hold.rec = true;
      document.body.classList.add('ai-holding');
      swallowClick();
      navigator.vibrate?.(15);
      holdUI('hold');
      const ok = await recStart(true);
      if (!ok) { hold = null; document.body.classList.remove('ai-holding'); return; }
      // Let go while the microphone prompt was up: keep recording, hands free.
      if (!hold) { holdUI('locked'); }
    }, HOLD_MS);
  });
  document.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id) return;
    const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
    if (hold.blocked) return;
    if (!hold.rec) { if (Math.hypot(dx, dy) > hold.tol) { clearTimeout(hold.timer); hold = null; } return; }   // a drag: magic plus
    e.preventDefault();
    if (hold.locked) return;
    const bar = document.querySelector('.ai-hold'); if (bar) bar.style.setProperty('--dx', Math.min(0, dx) + 'px');
    if (dx < -110) { hold = null; recStop(true); C.toast('Recording canceled'); endHold(); }
    else if (dy < -70) { hold.locked = true; holdUI('locked'); navigator.vibrate?.(10); }
  }, { passive: false });
  const up = e => {
    if (!hold || e.pointerId !== hold.id) return;
    const h = hold; hold = null;
    clearTimeout(h.timer);
    if (h.blocked) { endHold(); return; }
    if (!h.rec) return;   // a tap: the click adds a to-do as usual
    endHold();
    if (h.locked) return;
    if (e.type === 'pointercancel') { holdUI('locked'); return; }   // iOS took the touch: keep recording, show buttons
    if (rec.on) recStop(); else holdUI('locked');
  };
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  document.addEventListener('contextmenu', e => { if (e.target.closest?.('#main .fab') && ready()) e.preventDefault(); });
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-hold]'); if (!b) return;
    if (b.dataset.hold === 'send') recStop(); else { recStop(true); C.toast('Recording canceled'); }
  });
}
function endHold() { setTimeout(() => document.body.classList.remove('ai-holding'), 60); }
function swallowClick() {
  const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', stop, true), 1500);
}
function holdUI(mode) {
  let bar = document.querySelector('.ai-hold');
  if (!mode) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.className = 'ai-hold'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
  bar.dataset.mode = mode;
  bar.innerHTML = mode === 'hold'
    ? `<span class="ai-rec-dot"></span><b data-ai-rec-time>${fmtSecs(rec.secs)}</b><span class="ai-hold-hint">‹ Slide to cancel</span><span class="ai-hold-lock" aria-hidden="true">⌃<br><small>Lock</small></span>`
    : `<span class="ai-rec-dot"></span><b data-ai-rec-time>${fmtSecs(rec.secs)}</b><span class="ai-hold-hint">Ramble · listening</span><button class="btn-small ghost" data-hold="cancel">Cancel</button><button class="btn-small primary" data-hold="send">Send</button>`;
}

function whenLabel(w) {
  if (!w) return '';
  if (w === S.today()) return 'Today';
  if (w === S.addDays(S.today(), 1)) return 'Tomorrow';
  if (w === 'someday') return 'Someday';
  return C.fmtDate(w);
}
const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function normWhen(v) {
  if (v === 'today') return S.today();
  if (v === 'tomorrow') return S.addDays(S.today(), 1);
  if (v === 'someday') return 'someday';
  return isDate(v) ? v : null;
}
function findProject(name) {
  if (!name) return null;
  const n = String(name).trim().toLowerCase();
  const ps = S.list('project', p => p.status === 'open');
  return (ps.find(p => (p.title || '').toLowerCase() === n) || ps.find(p => (p.title || '').toLowerCase().startsWith(n)))?.id || null;
}
function dateLine() {
  const d = new Date();
  return `Today is ${d.toLocaleDateString('en-US', { weekday: 'long' })} ${S.today()}.`;
}
async function rambleGo() {
  ramble.text = (document.querySelector('[data-ai-ramble]')?.value.trim() || ramble.text || '').trim();
  if (!ramble.text) return;
  const projects = S.list('project', p => p.status === 'open').map(p => p.title).filter(Boolean).slice(0, 80);
  const tags = S.list('tag').map(t => t.title).slice(0, 60);
  const sys = `You turn a person's messy brain dump (English or Portuguese, maybe dictated) into clear to-dos for their task app. ${dateLine()}
Keep each to-do short, starting with a verb, in the language the person used. Don't invent tasks. Put extra detail in notes.
Only use a project from this list, spelled exactly, when it clearly fits: ${JSON.stringify(projects)}. Existing tags: ${JSON.stringify(tags)}.
Return {"todos":[{"title":"","notes":"","when":"today|tomorrow|someday|YYYY-MM-DD|null","deadline":"YYYY-MM-DD|null","project":"name|null","tags":[]}]}. Use when only if the person said when.`;
  busy = 'ramble'; err = ''; C.render();
  try {
    const r = await run(sys, ramble.text);
    ramble.items = (Array.isArray(r.todos) ? r.todos : []).filter(t => t && t.title).slice(0, 40).map(t => ({
      title: String(t.title).slice(0, 200), notes: t.notes ? String(t.notes).slice(0, 2000) : '', when: normWhen(t.when),
      deadline: isDate(t.deadline) ? t.deadline : null, projectId: findProject(t.project),
      tags: (Array.isArray(t.tags) ? t.tags : []).map(String).filter(Boolean).slice(0, 5), keep: true }));
  } catch (e) { err = e.message; }
  busy = ''; C.render();
}
function rambleAdd() {
  const keep = (ramble.items || []).filter(t => t.keep && t.title.trim());
  // New to-dos go to the top, in the order they were said.
  const top = S.topOrder() - keep.length;
  const made = keep.map((t, i) => S.create('task', { order: top + i, title: t.title.trim(), notes: t.notes, when: t.when, deadline: t.deadline, projectId: t.projectId,
    tagIds: t.tags.map(n => S.tagByName(n)?.id).filter(Boolean) }));
  ramble.open = false; ramble.items = null; ramble.text = '';
  C.toast(`Added ${made.length} to-do${made.length === 1 ? '' : 's'}`, () => made.forEach(t => S.remove(t.id)));
  C.render();
}

// ---------- Morning brief (Today) ----------
const BRIEF_KEY = 'daybook.ai.brief';
let briefOpen = false;
const savedBrief = () => { try { const b = JSON.parse(localStorage.getItem(BRIEF_KEY)); return b && b.date === S.today() ? b.text : ''; } catch { return ''; } };
export function briefButton() { return ready() ? `<button class="btn-small" data-act="ai-brief" aria-expanded="${briefOpen}">Brief</button>` : ''; }
export function briefPanel() {
  if (!briefOpen || !ready()) return '';
  const e = C.esc, text = savedBrief();
  const body = busy === 'brief' ? '<p class="muted">Writing your brief…</p>' : text
    ? text.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => /^[-•*]\s/.test(l) ? `<p class="ai-li">• ${e(l.replace(/^[-•*]\s+/, '').replace(/\*\*/g, ''))}</p>` : `<p>${e(l.replace(/\*\*/g, '').replace(/^#+\s*/, ''))}</p>`).join('')
    : (err ? '' : '<p class="muted">No brief yet.</p>');
  return `<section class="org card ai-card"><div class="org-head"><span class="muted small">Morning brief · AI</span><button class="icon-btn" data-act="ai-brief" aria-label="Close brief">${C.I.x}</button></div>
    ${body}${err ? `<p class="small ai-err" role="alert">${e(err)}</p>` : ''}
    <div class="row"><button class="btn-small" data-act="ai-brief-new"${busy ? ' disabled' : ''}>Write it again</button></div></section>`;
}
function taskLine(t, n) {
  const p = t.projectId && S.get(t.projectId);
  return [`${n}. ${t.title || 'Untitled'}`, t.when && t.when !== 'someday' ? `when ${t.when}` : t.when === 'someday' ? 'someday' : '', t.deadline ? `deadline ${t.deadline}` : '',
    p ? `project "${p.title}"` : (S.isNext(t) ? 'on the Next list' : !t.areaId && !t.when ? 'inbox' : ''), t.waitingOn ? `waiting on ${t.waitingOn.who || 'someone'} since ${t.waitingOn.since || '?'}` : '',
    t.estimate ? `${t.estimate} min` : '', `added ${Math.floor((Date.now() - (t.createdAt || Date.now())) / 86400000)}d ago`].filter(Boolean).join(' · ');
}
function openTasks(limit = 150) {
  const today = S.today(), soon = S.addDays(today, 7);
  const open = S.list('task', t => t.status === 'open' && (!t.projectId || S.get(t.projectId)?.status === 'open'));
  const score = t => (t.when && t.when !== 'someday' && t.when <= today ? 0 : t.deadline && t.deadline <= soon ? 1 : !t.projectId && !t.areaId && !t.when && !t.nextAt ? 2 : t.waitingOn ? 3 : t.when && t.when !== 'someday' && t.when <= soon ? 4 : 5);
  return open.sort((a, b) => score(a) - score(b)).slice(0, limit);
}
async function briefNew() {
  const ts = openTasks(120);
  const events = (C.todayEvents?.() || []).map(ev => `${ev.time || ''} ${ev.title}`.trim());
  const sys = `You write a short, warm morning brief for a busy person using their task app. ${dateLine()}
Plain text, no Markdown headings, under 140 words: one line on the shape of the day, then "Top 3:" with three "- " lines picked from the to-dos (most important or time-sensitive first), then one line on anything late, due soon or waited on too long. Use the language most to-dos are written in.`;
  const prompt = `To-dos:\n${ts.map((t, i) => taskLine(t, i + 1)).join('\n') || '(none)'}${events.length ? `\n\nToday's calendar:\n${events.join('\n')}` : ''}`;
  busy = 'brief'; err = ''; C.render();
  try { const text = await run(sys, prompt, false); localStorage.setItem(BRIEF_KEY, JSON.stringify({ date: S.today(), text })); }
  catch (e) { err = e.message; }
  busy = ''; C.render();
}

// ---------- Organize › Ask AI ----------
let orgQs = [], orgDone = new Set();
export const orgBusy = () => busy === 'org';
export function orgButton() { return ready() ? `<button class="btn-small" data-act="ai-org"${busy ? ' disabled' : ''}>${busy === 'org' ? 'Asking AI…' : 'Ask AI'}</button>` : ''; }
export function orgQuestions() { return orgQs.filter(q => !orgDone.has(q.key) && S.get(q.task.id)?.status === 'open'); }
export function orgAnswered(key) { orgDone.add(key); }
async function orgAsk() {
  const ts = openTasks(150);
  const projects = S.list('project', p => p.status === 'open').map(p => p.title).filter(Boolean).slice(0, 80);
  const sys = `You help a person organize their task list. ${dateLine()} Suggest up to 8 helpful changes, most useful first: inbox items that belong in a project, overdue items to move, things for today, items better parked as next (needs doing, just not today) or someday (maybe one day), things to do before a deadline.
Projects: ${JSON.stringify(projects)}.
Return {"suggestions":[{"n":<to-do number>,"action":"today|tomorrow|next|someday|date|project","date":"YYYY-MM-DD","project":"exact project name","why":"one short friendly question to ask the person, in the language of the to-do"}]}. Never suggest deleting or completing.`;
  busy = 'org'; err = ''; C.render();
  try {
    const r = await run(sys, ts.map((t, i) => taskLine(t, i + 1)).join('\n'));
    const today = S.today();
    orgQs = (Array.isArray(r.suggestions) ? r.suggestions : []).map(s => {
      const t = ts[(+s.n || 0) - 1]; if (!t) return null;
      let patch = null, label = '';
      if (s.action === 'today') { patch = { when: today }; label = 'Yes, today'; }
      else if (s.action === 'tomorrow') { patch = { when: S.addDays(today, 1) }; label = 'Yes, tomorrow'; }
      else if (s.action === 'next') { patch = S.toNext(); label = 'Yes, Next'; }
      else if (s.action === 'someday') { patch = { when: 'someday' }; label = 'Yes, someday'; }
      else if (s.action === 'date' && isDate(s.date)) { patch = { when: s.date }; label = `Yes, ${C.fmtDate(s.date)}`; }
      else if (s.action === 'project') { const pid = findProject(s.project); if (pid && pid !== t.projectId) { patch = S.taskHome('project', pid); label = `Move to ${S.get(pid).title}`; } }
      if (!patch) return null;
      return { key: `ai:${t.id}:${s.action}:${Date.now()}`, task: t, q: String(s.why || 'Make this change?').slice(0, 200), options: [[label, patch], ['No', null]] };
    }).filter(Boolean);
    if (!orgQs.length) C.toast('The AI had no suggestions. Looks tidy.');
  } catch (e) { err = e.message; C.toast(e.message); }
  busy = ''; C.render();
}

// ---------- clicks ----------
export async function action(act, el) {
  try {
    if (act === 'ai-prov') { pick = el.dataset.v; err = ''; C.render(); }
    else if (act === 'ai-save') {
      const key = document.querySelector('[data-ai-key]')?.value.trim() || '', model = document.querySelector('[data-ai-model]')?.value.trim() || '';
      const provider = pick || st?.provider || 'groq';
      if (!key && !(st?.hasKey && st.provider === provider)) { err = `Paste your ${PROVIDERS[provider].name} key first.`; C.render(); return; }
      busy = 'save'; err = ''; C.render();
      st = await Y.ai({ do: 'save', provider, key, model }); pick = null; busy = '';
      if (key) { busy = 'test'; C.render(); const r = await Y.ai({ do: 'test' }); busy = ''; C.toast(`Connected. ${r.text.slice(0, 80)}`); load(true); }
      else { C.toast('Saved'); C.render(); }
    }
    else if (act === 'ai-test') { busy = 'test'; err = ''; C.render(); const r = await Y.ai({ do: 'test' }); busy = ''; C.toast(`It works: ${r.text.slice(0, 80)}`); load(true); }
    else if (act === 'ai-off') { st = await Y.ai({ do: 'off' }); pick = null; C.toast('AI key removed'); C.render(); }
    else if (act === 'ai-rec') await recStart();
    else if (act === 'ai-rec-stop') recStop();
    else if (act === 'ai-rec-cancel') recStop(true);
    else if (act === 'ai-ramble') { if (rec.on) recStop(true); ramble.open = !ramble.open; err = ''; C.render(); if (ramble.open && !ramble.items && !matchMedia('(pointer: coarse)').matches) setTimeout(() => document.querySelector('[data-ai-ramble]')?.focus(), 40); }
    else if (act === 'ai-ramble-go') await rambleGo();
    else if (act === 'ai-ramble-back') { ramble.items = null; C.render(); }
    else if (act === 'ai-ramble-add') rambleAdd();
    else if (act === 'ai-brief') { briefOpen = !briefOpen; err = ''; if (briefOpen && !savedBrief()) await briefNew(); else C.render(); }
    else if (act === 'ai-brief-new') await briefNew();
    else if (act === 'ai-org') await orgAsk();
    else return false;
  } catch (x) { busy = ''; err = x.message; C.render(); }
  return true;
}
// Typing in Ramble keeps the text across re-renders; ticks and title edits on the preview.
export function input(el) {
  if (el.matches('[data-ai-ramble]')) { ramble.text = el.value; return true; }
  if (el.matches('[data-ai-title]')) { const t = ramble.items?.[+el.dataset.aiTitle]; if (t) t.title = el.value; return true; }
  if (el.matches('[data-ai-keep]')) { const t = ramble.items?.[+el.dataset.aiKeep]; if (t) { t.keep = el.checked; C.render(); } return true; }
  return false;
}
