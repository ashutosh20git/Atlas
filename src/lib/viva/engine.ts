// Runs one viva question through its steps (guide 10.1). Takes a model and returns the
// new turn state plus a log of model calls; the server action stores both.
import type { VivaQuestion } from "@/lib/content/schema";
import { Grade, gradeTotal } from "./core";

export type Usage = { input: number; output: number };
export type ModelResult<T> = { value: T | null; usage: Usage; error?: string };

/** The one small interface every provider implements (guide 10.3). */
export interface VivaModel {
  name: string;
  followUp(q: VivaQuestion, answer: string): Promise<ModelResult<string>>;
  grade(q: VivaQuestion, answer: string, followUp: string, followUpAnswer: string): Promise<ModelResult<Grade>>;
}

export type StoredGrade = Grade & { total: number };
export type TurnState = {
  answer: string | null;
  follow_up: string | null;
  follow_up_source: "ai" | "bank" | null;
  follow_up_answer: string | null;
  grade: StoredGrade | null;
};
export type CallLog = { kind: "follow_up" | "grade"; usage: Usage; error?: string };

/** Try once, retry once (guide 10.3). */
async function twice<T>(fn: () => Promise<ModelResult<T>>, kind: CallLog["kind"], calls: CallLog[]) {
  for (let i = 0; i < 2; i++) {
    let r: ModelResult<T>;
    try {
      r = await fn();
    } catch (e) {
      r = { value: null, usage: { input: 0, output: 0 }, error: e instanceof Error ? e.name : "error" };
    }
    calls.push({ kind, usage: r.usage, ...(r.error ? { error: r.error } : {}) });
    if (r.value !== null) return r.value;
  }
  return null;
}

export async function submitAnswer(turn: TurnState, q: VivaQuestion, answer: string, model: VivaModel) {
  if (turn.answer !== null) throw new Error("Viva steps must be done in order");
  const calls: CallLog[] = [];
  const fu = await twice(() => model.followUp(q, answer), "follow_up", calls);
  const clean = fu?.trim().slice(0, 400);
  const state: TurnState = {
    ...turn,
    answer,
    follow_up: clean || q.followUps[0],
    follow_up_source: clean ? "ai" : "bank",
  };
  return { state, calls };
}

export async function markTurn(turn: TurnState, q: VivaQuestion, model: VivaModel) {
  if (turn.answer === null || turn.follow_up === null || turn.follow_up_answer === null || turn.grade !== null) throw new Error("Viva steps must be done in order");
  const calls: CallLog[] = [];
  const raw = await twice(
    async () => {
      const r = await model.grade(q, turn.answer!, turn.follow_up!, turn.follow_up_answer!);
      const ok = r.value ? Grade.safeParse(r.value) : null;
      return ok?.success ? { ...r, value: ok.data } : { ...r, value: null, error: r.error ?? "invalid" };
    },
    "grade",
    calls,
  );
  return { state: { ...turn, grade: raw ? { ...raw, total: gradeTotal(raw) } : null }, calls };
}

export async function submitFollowUpAnswer(turn: TurnState, q: VivaQuestion, text: string, model: VivaModel) {
  if (turn.answer === null || turn.follow_up === null || turn.follow_up_answer !== null) throw new Error("Viva steps must be done in order");
  return markTurn({ ...turn, follow_up_answer: text }, q, model);
}
