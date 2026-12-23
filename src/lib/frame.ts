import { playLinks, putFile } from './client';
import { frames } from './poster';

type Still = { image: Blob; url: string };
const known = new Map<string, Promise<Still | null>>();
const saved = new Set<string>();
const line: (() => void)[] = [];
let busy = 0;

/** At most two videos are read at a time. */
async function turn<T>(work: () => Promise<T>): Promise<T> {
  if (busy >= 2) await new Promise<void>(go => line.push(go)); else busy++;
  try { return await work(); }
  finally { const next = line.shift(); if (next) next(); else busy--; }
}

/** A still picture from a published video that has no thumbnail. The download stops once it is drawn, and the picture is kept for this visit. */
export function stillOf(id: string) {
  let still = known.get(id);
  if (!still) {
    still = turn(async () => {
      // A new link, because a copy cached by the player could not be drawn from.
      const links = await playLinks(id, true);
      const [image] = (await frames(links.urls?.['480'] || links.url, [0.25])).images;
      return image ? { image, url: URL.createObjectURL(image) } : null;
    }).catch(() => null);
    known.set(id, still);
    void still.then(result => { if (!result) known.delete(id); });
  }
  return still;
}

/** Keeps the picture as the thumbnail, so later visitors download only that. */
export function keepStill(id: string, image: Blob) {
  if (saved.has(id)) return;
  saved.add(id);
  putFile('poster', image, id, true).catch(() => { /* The next visit can try again. */ });
}
