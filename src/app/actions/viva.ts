"use server";
import { z } from "zod";
import { getExperiment } from "@/lib/content";
import { currentUser } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { cleanAnswer, MAX_ANSWER, pickQuestions } from "@/lib/viva/core";
import { markTurn, submitAnswer, submitFollowUpAnswer } from "@/lib/viva/engine";
import { VIVA_LIMITS, vivaModel, vivaReady } from "@/lib/viva/provider";
import { finishIfDone, loadAttempt, recordUsage, saveTurn, viewOf, type VivaView } from "@/lib/viva/store";
import { createLimiter } from "@/lib/rate-limit";

// Server side of the AI viva (guide 10). Every action verifies the user, checks the
// attempt belongs to them and validates input before calling the model.

export type VivaResult = { ok: true; view: VivaView } | { ok: false; message: string };

const steps = createLimiter({ limit: 60, windowMs: 60 * 60_000 });
const Id = z.string().uuid();
const Position = z.number().int().min(1).max(3);

async function user() {
  if (!vivaReady()) return null;
  const { user } = await currentUser();
  return user;
}

export async function startViva(subject: string, slug: string): Promise<{ ok: true; attemptId: string } | { ok: false; message: string }> {
  const u = await user();
  if (!u) return { ok: false, message: "Sign in to start a practice viva." };
  const e = getExperiment(String(subject), String(slug));
  if (!e) return { ok: false, message: "That experiment was not found." };
  const db = adminClient();
  const { data: open } = await db
    .from("viva_attempts")
    .select("id")
    .eq("user_id", u.id)
    .eq("subject", e.meta.subject)
    .eq("experiment_slug", e.meta.slug)
    .eq("status", "active")
    .maybeSingle();
  if (open) return { ok: true, attemptId: open.id };
  const { data: last } = await db
    .from("viva_attempts")
    .select("id")
    .eq("user_id", u.id)
    .eq("subject", e.meta.subject)
    .eq("experiment_slug", e.meta.slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data: lastTurns } = last ? await db.from("viva_turns").select("question_id").eq("attempt_id", last.id) : { data: [] };
  const questions = pickQuestions(e.viva, (lastTurns ?? []).map((t) => t.question_id), Math.random);
  const { data, error } = await db.rpc("start_viva_attempt", {
    p_user: u.id,
    p_subject: e.meta.subject,
    p_slug: e.meta.slug,
    p_questions: questions,
    p_daily: VIVA_LIMITS.perDay,
    p_monthly: VIVA_LIMITS.perMonth,
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) return { ok: false, message: "The viva could not start. Try again in a minute." };
  if (row.reason === "daily_limit") return { ok: false, message: `You have used your ${VIVA_LIMITS.perDay} practice vivas for today. Practise with the question list, and try again tomorrow.` };
  if (row.reason === "monthly_limit") return { ok: false, message: "AI viva practice has reached its limit for this month. Everything else in ATLAS still works; practise with the question list for now." };
  return { ok: true, attemptId: row.attempt_id };
}

export async function getViva(attemptId: string): Promise<VivaResult> {
  const u = await user();
  if (!u || !Id.safeParse(attemptId).success) return { ok: false, message: "Sign in to see this viva." };
  const loaded = await loadAttempt(attemptId, u.id);
  if (!loaded) return { ok: false, message: "That viva was not found." };
  return { ok: true, view: await viewOf(loaded.attempt, loaded.turns, loaded.bank) };
}

/** The next step for one question: an answer, then the follow-up answer (which is then marked). */
export async function answerViva(attemptId: string, position: number, text: string): Promise<VivaResult> {
  const u = await user();
  if (!u) return { ok: false, message: "Sign in to continue." };
  if (!Id.safeParse(attemptId).success || !Position.safeParse(position).success) return { ok: false, message: "That viva was not found." };
  const answer = cleanAnswer(text);
  if (!answer) return { ok: false, message: `Write an answer of at most ${MAX_ANSWER.toLocaleString("en-IN")} characters.` };
  if (!steps.check(u.id)) return { ok: false, message: "Too many answers in an hour. Take a break and come back." };
  const model = vivaModel();
  const loaded = await loadAttempt(attemptId, u.id);
  if (!model || !loaded || loaded.attempt.status !== "active") return { ok: false, message: "That viva is closed." };
  const turn = loaded.turns.find((t) => t.position === position)!;
  if (loaded.turns.some((t) => t.position < position && !t.follow_up_answer)) return { ok: false, message: "Answer the earlier question first." };
  const q = loaded.bank.find((x) => x.id === turn.question_id)!;
  let result;
  if (turn.answer === null) result = await submitAnswer(turn, q, answer, model);
  else if (turn.follow_up_answer === null) result = await submitFollowUpAnswer(turn, q, answer, model);
  else return { ok: false, message: "This question is already answered." };
  await saveTurn(turn.id, result.state);
  await recordUsage(result.calls);
  const turns = loaded.turns.map((t) => (t.id === turn.id ? { ...t, ...result.state } : t));
  await finishIfDone(loaded.attempt, turns);
  return { ok: true, view: await viewOf({ ...loaded.attempt }, turns, loaded.bank) };
}

/** Marking failed earlier; try again without losing the answers. */
export async function retryMarking(attemptId: string, position: number): Promise<VivaResult> {
  const u = await user();
  if (!u || !Id.safeParse(attemptId).success || !Position.safeParse(position).success) return { ok: false, message: "Sign in to continue." };
  if (!steps.check(u.id)) return { ok: false, message: "Too many tries in an hour. Take a break and come back." };
  const model = vivaModel();
  const loaded = await loadAttempt(attemptId, u.id);
  const turn = loaded?.turns.find((t) => t.position === position);
  if (!model || !loaded || !turn || !turn.follow_up_answer || turn.grade) return { ok: false, message: "There is nothing to mark here." };
  const q = loaded.bank.find((x) => x.id === turn.question_id)!;
  const result = await markTurn(turn, q, model);
  await saveTurn(turn.id, result.state);
  await recordUsage(result.calls);
  const turns = loaded.turns.map((t) => (t.id === turn.id ? { ...t, ...result.state } : t));
  await finishIfDone(loaded.attempt, turns);
  return { ok: true, view: await viewOf(loaded.attempt, turns, loaded.bank) };
}

/** "Report a wrong mark": stores the turn id for a reviewer. */
export async function reportMark(turnId: string): Promise<{ ok: boolean }> {
  const u = await user();
  if (!u || !Id.safeParse(turnId).success) return { ok: false };
  const db = adminClient();
  const { data: turn } = await db.from("viva_turns").select("id, grade, viva_attempts!inner(user_id)").eq("id", turnId).eq("viva_attempts.user_id", u.id).maybeSingle();
  if (!turn?.grade) return { ok: false };
  const { error } = await db.from("viva_reports").upsert({ turn_id: turnId, user_id: u.id }, { onConflict: "turn_id", ignoreDuplicates: true });
  return { ok: !error };
}
