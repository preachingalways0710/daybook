// Kids' names in "Waiting on" (Settings › Kids' login). Typed by hand, so compared
// without capitals, accents or extra spaces; "Tom and Bea" is both. Whole names only.
// Same rule as kids_named() in api/kids.php.
export const kidNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^[\s@.]+|[\s@.]+$/g, '').replace(/\s+/g, ' ');
export function kidsNamed(who, kids) {
  const parts = String(who || '').split(/\s*[,&+/;]\s*|\s+(?:and|e)\s+/i).map(kidNorm);
  return kids.filter(k => [k.name, ...(k.also || [])].some(n => parts.includes(kidNorm(n)))).map(k => k.name);
}
// The names box in Settings: one child per line, other spellings after a slash ("Tom / Tommy").
export const parseKids = text => text.split(/\n/).map(l => l.split('/').map(s => s.trim()).filter(Boolean)).filter(l => l.length).map(([name, ...also]) => ({ name, also }));
export const kidsText = kids => kids.map(k => [k.name, ...(k.also || [])].join(' / ')).join('\n');
