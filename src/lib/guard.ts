/** Lets a page ask before the agent leaves it, for example during an upload. */
let ask: (() => Promise<boolean>) | null = null;

export function setGuard(next: (() => Promise<boolean>) | null) { ask = next; }
export function guarded() { return !!ask; }
export async function mayLeave() {
  if (!ask) return true;
  const ok = await ask();
  if (ok) ask = null;
  return ok;
}

/** How the agent reached this page. */
export const trip = { back: false, inside: false };

/** Card details kept so the next page can show them before its own request finishes. */
const previews = new Map<string, { title: string; poster_url: string | null }>();
export function setPreview(id: string, value: { title: string; poster_url: string | null }) { previews.set(id, value); }
export function preview(id: string) { return previews.get(id); }
