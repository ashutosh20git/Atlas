// Small in-memory search over experiments, syllabus topics and resources (guide 6).

export type SearchEntry = { kind: "experiment" | "topic" | "resource"; title: string; href: string; text: string; detail?: string };
type Indexed = SearchEntry & { t: string; b: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const MAX_QUERY = 100;

export function buildIndex(entries: SearchEntry[]): Indexed[] {
  return entries.map((e) => ({ ...e, t: ` ${norm(e.title)} `, b: ` ${norm(e.text)} ` }));
}

/** Every word must appear (as a word prefix) in the title or text. Title hits rank first. */
export function search(index: Indexed[], q: string, limit = 30): SearchEntry[] {
  const words = norm(q.slice(0, MAX_QUERY)).split(" ").filter((w) => w.length >= 2);
  if (!words.length) return [];
  const kindRank = { experiment: 0, topic: 1, resource: 2 } as const;
  return index
    .map((e) => {
      let score = 0;
      for (const w of words) {
        if (e.t.includes(` ${w}`)) score += 3;
        else if (e.b.includes(` ${w}`)) score += 1;
        else return null;
      }
      return { e, score };
    })
    .filter((x): x is { e: Indexed; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || kindRank[a.e.kind] - kindRank[b.e.kind])
    .slice(0, limit)
    .map(({ e }) => ({ kind: e.kind, title: e.title, href: e.href, text: e.text, detail: e.detail }));
}
