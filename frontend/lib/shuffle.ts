/**
 * Fisher-Yates in-place shuffle returning a fresh array copy.
 * Call inside client-side useEffect / post-hydration so SSR HTML stays deterministic
 * while every customer page refresh sees a freshly shuffled product order.
 */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
