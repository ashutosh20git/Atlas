// Pure progress rules (guide 6.1 and 6.2). Storage lives in progress.ts.

export type Step = "manual" | "video" | "quiz" | "viva";
export type StepRecord = Partial<Record<Step, { at: string; best?: number }>>;

/** Quiz passes at 4 of 5. */
export const QUIZ_PASS = 4;

export const stepLabel: Record<Step, string> = { manual: "manual", video: "video", quiz: "quiz", viva: "viva" };

export function isDone(step: Step, rec: StepRecord): boolean {
  const r = rec[step];
  if (!r) return false;
  return step === "quiz" ? (r.best ?? 0) >= QUIZ_PASS : true;
}

export function summarise(steps: Step[], rec: StepRecord) {
  const done = steps.filter((s) => isDone(s, rec));
  const left = steps.filter((s) => !isDone(s, rec));
  return { total: steps.length, doneCount: done.length, done, left, next: left[0] ?? null };
}

/** Keyed by "subject/slug". */
export type ProgressMap = Record<string, StepRecord>;

export type ProgressRow = { subject: string; experiment_slug: string; step: Step; best_score: number | null; completed_at: string };

const STEPS: Step[] = ["manual", "video", "quiz", "viva"];

/**
 * Combine browser and server progress. Each step keeps the earliest completion time and the
 * best score. The viva step is only ever taken from the server, which is the only writer.
 */
export function mergeProgress(local: ProgressMap, server: ProgressMap): ProgressMap {
  const out: ProgressMap = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(server)])) {
    const rec: StepRecord = {};
    for (const step of STEPS) {
      const a = step === "viva" ? undefined : local[key]?.[step];
      const b = server[key]?.[step];
      if (!a && !b) continue;
      const at = !a ? b!.at : !b ? a.at : a.at < b.at ? a.at : b.at;
      const best = Math.max(a?.best ?? -1, b?.best ?? -1);
      rec[step] = best >= 0 ? { at, best } : { at };
    }
    if (Object.keys(rec).length) out[key] = rec;
  }
  return out;
}

export function mapToRows(map: ProgressMap): ProgressRow[] {
  return Object.entries(map).flatMap(([key, rec]) => {
    const [subject, experiment_slug] = key.split("/");
    return STEPS.filter((s) => rec[s]).map((step) => ({
      subject,
      experiment_slug,
      step,
      best_score: rec[step]!.best ?? null,
      completed_at: rec[step]!.at,
    }));
  });
}

export function rowsToMap(rows: ProgressRow[]): ProgressMap {
  const out: ProgressMap = {};
  for (const r of rows) {
    const key = `${r.subject}/${r.experiment_slug}`;
    out[key] ??= {};
    out[key][r.step] = r.best_score === null ? { at: new Date(r.completed_at).toISOString() } : { at: new Date(r.completed_at).toISOString(), best: Number(r.best_score) };
  }
  return out;
}
