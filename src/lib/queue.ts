/** How a playlist plays in this tab: the shuffled order, and whether it starts again at the end. */
export type Queue = { order: string[] | null; loop: boolean };

const keyOf = (id: string) => `atlas:queue:${id}`;

export function readQueue(id: string): Queue {
  try {
    const value = JSON.parse(sessionStorage.getItem(keyOf(id)) || 'null');
    if (value) return { order: Array.isArray(value.order) ? value.order : null, loop: !!value.loop };
  } catch { /* Play in the normal order. */ }
  return { order: null, loop: false };
}

export function saveQueue(id: string, queue: Queue) {
  try { sessionStorage.setItem(keyOf(id), JSON.stringify(queue)); } catch { /* The choice lasts until the next page. */ }
}

/** A random order. The video that is playing stays first. */
export function shuffled(ids: string[], first?: string) {
  const rest = ids.filter(id => id !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return first && ids.includes(first) ? [first, ...rest] : rest;
}

/** Videos added after the shuffle come last. */
export function inOrder<T extends { id: string }>(videos: T[], order: string[] | null) {
  if (!order) return videos;
  const place = new Map(order.map((id, i) => [id, i]));
  return [...videos].sort((a, b) => (place.get(a.id) ?? order.length) - (place.get(b.id) ?? order.length));
}
