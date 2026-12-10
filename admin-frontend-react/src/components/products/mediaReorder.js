/** Reorder helpers for product wizard media (touch + desktop). */

export function moveItem(list, fromIdx, toIdx) {
  if (!Array.isArray(list) || fromIdx === toIdx) return list;
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, item);
  return next;
}

export function logMediaReorder(data) {
  // #region agent log
  fetch("http://127.0.0.1:7896/ingest/89e60d83-694f-49b3-8a65-19c43e3fa97c", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "e0b0c1" },
    body: JSON.stringify({
      sessionId: "e0b0c1",
      runId: "post-fix",
      hypothesisId: "A",
      location: "mediaReorder.js",
      message: "media reorder action",
      data: {
        ...data,
        pointerCoarse: typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
        maxTouchPoints: typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion
}
