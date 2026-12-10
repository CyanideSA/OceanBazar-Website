/** Reorder helpers for product wizard media (touch + desktop). */

export function moveItem(list, fromIdx, toIdx) {
  if (!Array.isArray(list) || fromIdx === toIdx) return list;
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, item);
  return next;
}
