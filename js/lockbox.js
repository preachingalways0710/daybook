// Lockbox: the encryption behind locked notes. Pure functions on WebCrypto, no screen and no storage.
//
// A lock (`lock` record) holds one random 256-bit key, wrapped with a key made from the person's
// password (PBKDF2-SHA-256). Notes and files are sealed with the random key (AES-256-GCM), so changing
// the password only wraps the key again. The password and the unwrapped key are never stored or sent.
// Each sealed thing is tied to its record's id, so one cannot be swapped for another.
const ITER = 600000;   // OWASP's figure for PBKDF2-HMAC-SHA256
const enc = new TextEncoder(), dec = new TextDecoder();

export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const random = n => crypto.getRandomValues(new Uint8Array(n));
const gcm = (iv, tag) => ({ name: 'AES-GCM', iv, additionalData: enc.encode('daybook:' + tag) });

async function passKey(password, salt, iter) {
  const raw = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const useKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function wrapRaw(raw, lockId, password, iter) {
  const salt = random(16), iv = random(12);
  const ct = await crypto.subtle.encrypt(gcm(iv, 'lock:' + lockId), await passKey(password, salt, iter), raw);
  return { v: 1, iter, salt: toB64(salt), iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}
// The raw key, or null if the password is wrong.
async function unwrapRaw(wrap, lockId, password) {
  const k = await passKey(password, fromB64(wrap.salt), wrap.iter);
  try { return new Uint8Array(await crypto.subtle.decrypt(gcm(fromB64(wrap.iv), 'lock:' + lockId), k, fromB64(wrap.ct))); }
  catch { return null; }
}

// A new lock: { wrap } goes in its record, { key } stays in memory.
export async function makeLock(lockId, password, iter = ITER) {
  const raw = random(32);
  const wrap = await wrapRaw(raw, lockId, password, iter), key = await useKey(raw);
  raw.fill(0);
  return { wrap, key };
}
export async function openLock(wrap, lockId, password) {
  const raw = await unwrapRaw(wrap, lockId, password);
  if (!raw) return null;
  const key = await useKey(raw); raw.fill(0);
  return key;
}
// The same key under a new password; null if the old password is wrong.
export async function changePassword(wrap, lockId, oldPass, newPass, iter = ITER) {
  const raw = await unwrapRaw(wrap, lockId, oldPass);
  if (!raw) return null;
  const w = await wrapRaw(raw, lockId, newPass, iter); raw.fill(0);
  return w;
}

// Anything that fits in JSON, kept in a record's `enc` field. tag: "note:<id>" or "attachment:<id>".
export async function seal(key, lockId, tag, value) {
  const iv = random(12);
  const ct = await crypto.subtle.encrypt(gcm(iv, tag), key, enc.encode(JSON.stringify(value)));
  return { v: 1, lock: lockId, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}
export async function unseal(key, tag, sealed) {
  return JSON.parse(dec.decode(await crypto.subtle.decrypt(gcm(fromB64(sealed.iv), tag), key, fromB64(sealed.ct))));
}
// A file: 12 random bytes, then the sealed contents.
export async function sealFile(key, tag, blob) {
  const iv = random(12);
  return new Blob([iv, await crypto.subtle.encrypt(gcm(iv, tag), key, await blob.arrayBuffer())], { type: 'application/octet-stream' });
}
export async function unsealFile(key, tag, blob, mime) {
  const b = new Uint8Array(await blob.arrayBuffer());
  return new Blob([await crypto.subtle.decrypt(gcm(b.subarray(0, 12), tag), key, b.subarray(12))], { type: mime });
}

// What is wrong with a new password, or '' if it will do.
export function passwordProblem(a, b, hint = '') {
  if (a.length < 8) return 'Use at least 8 characters.';
  if (a !== b) return 'The two passwords are not the same.';
  if (hint && hint.toLowerCase().includes(a.toLowerCase())) return 'The hint gives the password away. It is not kept secret.';
  return '';
}
