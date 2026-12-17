import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { showVivaScores } from "./provider";

export type PastAttempt = { id: string; subject: string; slug: string; status: string; score: number | null; createdAt: string };

/** The student's own attempts, newest first. Scores are hidden until marking is checked. */
export async function pastAttempts(userId: string, filter?: { subject: string; slug: string }): Promise<PastAttempt[]> {
  let q = adminClient()
    .from("viva_attempts")
    .select("id, subject, experiment_slug, status, score, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (filter) q = q.eq("subject", filter.subject).eq("experiment_slug", filter.slug);
  const { data } = await q;
  const shown = showVivaScores();
  return (data ?? []).map((r) => ({
    id: r.id,
    subject: r.subject,
    slug: r.experiment_slug,
    status: r.status,
    score: shown && r.score !== null ? Number(r.score) : null,
    createdAt: r.created_at,
  }));
}

export const fmtWhen = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(iso));
