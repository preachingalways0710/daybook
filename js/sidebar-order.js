// Order the smart lists and optional views in the task sidebar. This is a local UI preference.
export function orderedItems(available, saved = []) {
  const allowed = new Set(available), seen = new Set();
  const result = [];
  for (const key of saved) if (allowed.has(key) && !seen.has(key)) { result.push(key); seen.add(key); }
  for (const key of available) if (!seen.has(key)) { result.push(key); seen.add(key); }
  return result;
}

export function moveItem(items, id, targetId, after = false) {
  const result = [...items], from = result.indexOf(id), target = result.indexOf(targetId);
  if (from < 0 || target < 0 || from === target) return result;
  const [item] = result.splice(from, 1);
  const at = result.indexOf(targetId) + (after ? 1 : 0);
  result.splice(at, 0, item);
  return result;
}
