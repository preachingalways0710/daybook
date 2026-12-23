// Working together on shared projects: who a to-do is assigned to, comments,
// and an activity log ("who changed what"). Comments and activity are ordinary
// synced records (types `comment` and `activity`) scoped to the project.
import * as S from './store.js';
import * as Y from './sync.js';

export const me = () => (Y.user() && Y.user().email) || '';
// Me, my name and the children, for js/assigned.js.
export const who = () => ({ me: me(), myName: me() ? plainName(me()) : '', kids: Y.kidsList() });
export const shared = pid => Y.isShared(pid) && !!me();
export const people = pid => Y.people(pid);

// The name someone chose in Settings (first word, e.g. "Mike"), else a guess from the email.
export function plainName(email) {
  const chosen = Y.nameFor(email).trim();
  if (chosen) return chosen.split(/\s+/)[0];
  const n = email.split('@')[0].split(/[._+-]/)[0];
  return n.charAt(0).toUpperCase() + n.slice(1);
}
export const fullName = email => Y.nameFor(email).trim() || plainName(email);
// Find a person by what was typed after @ (first name, full name or email).
export function personNamed(text, pool) {
  const q = text.replace(/^@/, '').trim().toLowerCase(); if (!q) return '';
  return pool.find(e => plainName(e).toLowerCase() === q || fullName(e).toLowerCase() === q || e.toLowerCase() === q || e.split('@')[0].toLowerCase() === q) || '';
}
export const nameOf = email => !email ? '' : email === me() ? 'You' : plainName(email);
export const initial = email => (email ? email[0].toUpperCase() : '');
export const avatar = (email, esc) => email ? `<span class="avatar" title="${esc(email)}">${esc(initial(email))}</span>` : '';

export const comments = taskId => S.list('comment', c => c.taskId === taskId).sort((a, b) => a.createdAt - b.createdAt);
export const activity = pid => S.list('activity', a => a.projectId === pid).sort((a, b) => b.createdAt - a.createdAt);

function log(t, text) { S.create('activity', { projectId: t.projectId, taskId: t.id, text, by: me() }); }

// People you can @mention on this to-do: everyone in the project but you.
export const mentionable = pid => people(pid).filter(e => e !== me());
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const mentionRe = name => new RegExp(`(^|[^\\p{L}\\p{N}_])@${reEsc(name)}(?![\\p{L}\\p{N}_])`, 'iu');
export function addComment(t, body) {
  body = body.trim();
  if (!body) return;
  const mentions = mentionable(t.projectId).filter(e => mentionRe(plainName(e)).test(body) || mentionRe(e.split('@')[0]).test(body));
  S.create('comment', { taskId: t.id, projectId: t.projectId, body, author: me(), ...(mentions.length ? { mentions } : {}) });
  log(t, `commented on "${t.title || 'New To-Do'}"`);
}

// Log the changes that matter to the other person.
S.onLocalChange((r, keys, isNew) => {
  if (r.type !== 'task' || !shared(r.projectId)) return;
  const title = `"${r.title || 'New To-Do'}"`;
  if (isNew) { if (r.title) log(r, `added ${title}`); return; }
  if (keys.includes('deleted') && r.deleted) return log(r, `deleted ${title}`);
  if (keys.includes('status')) log(r, r.status === 'done' ? `completed ${title}` : r.status === 'canceled' ? `canceled ${title}` : `reopened ${title}`);
  if (keys.includes('assignee')) log(r, !r.assignee ? `unassigned ${title}` : r.assignee === me() ? `took ${title}` : `assigned ${title} to ${plainName(r.assignee)}`);
  if (keys.includes('projectId')) log(r, `moved ${title} into this project`);
  if (keys.includes('when') && r.when && r.when !== 'someday') log(r, `scheduled ${title} for ${r.when}`);
});
