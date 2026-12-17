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
