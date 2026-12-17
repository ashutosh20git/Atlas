import "server-only";
import { getExperiment } from "@/lib/content";
import type { VivaQuestion } from "@/lib/content/schema";
import { adminClient } from "@/lib/supabase/admin";
import { attemptScore, summarise } from "./core";
import type { CallLog, StoredGrade, TurnState } from "./engine";
import { showVivaScores } from "./provider";

// Viva records are written only by the server (RLS gives students read access to their own).
// Every function here takes the verified user id and checks ownership itself.

export type TurnRow = TurnState & { id: string; position: number; question_id: string };
export type AttemptRow = { id: string; user_id: string; subject: string; experiment_slug: string; status: string; score: number | null; created_at: string };

export type VivaTurnView = {
  turnId: string;
  position: number;
  level: VivaQuestion["level"];
  prompt: string;
  answer: string | null;
  followUp: string | null;
  followUpAnswer: string | null;
  feedback: { strong: string; missing: string; marks: { concept: number; followUp: number; terms: number; total: number } | null } | null;
  unmarked: boolean;
  reported: boolean;
};
export type VivaView = {
  attemptId: string;
  subject: string;
  slug: string;
  finished: boolean;
  showScores: boolean;
  turns: VivaTurnView[];
  summary: { score: number | null; weakest: string; question: string; readNext: { label: string; href: string } } | null;
};

const TURN_COLS = "id, position, question_id, answer, follow_up, follow_up_source, follow_up_answer, grade";

export async function loadAttempt(attemptId: string, userId: string) {
  const db = adminClient();
  const { data: attempt } = await db
    .from("viva_attempts")
    .select("id, user_id, subject, experiment_slug, status, score, created_at")
    .eq("id", attemptId)
    .eq("user_id", userId)
    .maybeSingle<AttemptRow>();
  if (!attempt) return null;
  const { data: turns } = await db.from("viva_turns").select(TURN_COLS).eq("attempt_id", attemptId).order("position").returns<TurnRow[]>();
  const e = getExperiment(attempt.subject, attempt.experiment_slug);
  if (!e || !turns || turns.length !== 3) return null;
  return { attempt, turns, bank: e.viva };
}

export async function saveTurn(turnId: string, state: TurnState) {
  const { error } = await adminClient()
    .from("viva_turns")
    .update({
      answer: state.answer,
      follow_up: state.follow_up,
      follow_up_source: state.follow_up_source,
      follow_up_answer: state.follow_up_answer,
      grade: state.grade,
    })
    .eq("id", turnId);
  if (error) throw new Error("Could not save the viva turn");
}

/** Token counts and error counts only (guide 10.4). */
export async function recordUsage(calls: CallLog[]) {
  if (!calls.length) return;
  const sum = (f: (c: CallLog) => number) => calls.reduce((a, c) => a + f(c), 0);
  await adminClient().rpc("record_viva_usage", {
    p_calls: calls.length,
    p_errors: calls.filter((c) => c.error).length,
    p_input: sum((c) => c.usage.input),
    p_output: sum((c) => c.usage.output),
  });
  for (const c of calls.filter((x) => x.error)) console.warn(`[viva] ${c.kind} failed: ${c.error}`);
}

/** When all three questions are marked: close the attempt and record the viva step. */
export async function finishIfDone(attempt: AttemptRow, turns: TurnRow[]) {
  if (attempt.status !== "active" || !turns.every((t) => t.grade)) return;
  const score = attemptScore(turns.map((t) => (t.grade as StoredGrade).total));
  const db = adminClient();
  await db.from("viva_attempts").update({ status: "finished", score, finished_at: new Date().toISOString() }).eq("id", attempt.id).eq("status", "active");
  const { data: prev } = await db
    .from("step_progress")
    .select("best_score")
    .eq("user_id", attempt.user_id)
    .eq("subject", attempt.subject)
    .eq("experiment_slug", attempt.experiment_slug)
    .eq("step", "viva")
    .maybeSingle();
  await db.from("step_progress").upsert({
    user_id: attempt.user_id,
    subject: attempt.subject,
    experiment_slug: attempt.experiment_slug,
    step: "viva",
    best_score: Math.max(score, Number(prev?.best_score ?? 0)),
    completed_at: new Date().toISOString(),
  });
}

export async function viewOf(attempt: AttemptRow, turns: TurnRow[], bank: VivaQuestion[]): Promise<VivaView> {
  const shown = showVivaScores();
  const { data: reports } = await adminClient().from("viva_reports").select("turn_id").in("turn_id", turns.map((t) => t.id));
  const reported = new Set((reports ?? []).map((r) => r.turn_id));
  const q = (id: string) => bank.find((x) => x.id === id)!;
  const finished = turns.every((t) => t.grade);
  return {
    attemptId: attempt.id,
    subject: attempt.subject,
    slug: attempt.experiment_slug,
    finished,
    showScores: shown,
    turns: turns.map((t) => ({
      turnId: t.id,
      position: t.position,
      level: q(t.question_id).level,
      prompt: q(t.question_id).prompt,
      answer: t.answer,
      followUp: t.follow_up,
      followUpAnswer: t.follow_up_answer,
      feedback: t.grade
        ? {
            strong: t.grade.strong,
            missing: t.grade.missing,
            marks: shown ? { concept: t.grade.concept, followUp: t.grade.followUp, terms: t.grade.terms, total: t.grade.total } : null,
          }
        : null,
      unmarked: t.follow_up_answer !== null && !t.grade,
      reported: reported.has(t.id),
    })),
    summary: finished
      ? {
          score: shown ? attemptScore(turns.map((t) => t.grade!.total)) : null,
          ...summarise(turns.map((t) => ({ question: q(t.question_id), total: t.grade!.total, missing: t.grade!.missing }))),
        }
      : null,
  };
}
