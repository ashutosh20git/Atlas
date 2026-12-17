"use server";
// Every function here can be called by a direct POST, so each one validates its input and
// verifies the user on the server before touching the database (guide 9 and 12).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { site } from "@/config/site";
import { hasPage } from "@/lib/content";
import { clientKey, limits } from "@/lib/limits";
import { mapToRows, mergeProgress, rowsToMap, type ProgressMap, type ProgressRow } from "@/lib/progress-core";
import { safeNext } from "@/lib/safe-redirect";
import { adminClient } from "@/lib/supabase/admin";
import { currentUser, serverClient } from "@/lib/supabase/server";

const Email = z.string().trim().toLowerCase().email().max(254);
const Key = z.string().regex(/^[a-z0-9-]{2,40}\/[a-z0-9-]{2,60}$/);
const Entry = z.object({ at: z.string().datetime(), best: z.number().min(0).max(10).optional() });
const Record_ = z.object({ manual: Entry.optional(), video: Entry.optional(), quiz: Entry.optional(), viva: Entry.optional() });
const Map_ = z.record(Key, Record_).refine((m) => Object.keys(m).length <= 200, "Too many entries");

export type SignInState = { status: "idle" | "sent" | "error"; message?: string };

export async function requestSignIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const sb = await serverClient();
  if (!sb) return { status: "error", message: "Accounts are not set up on this copy of ATLAS yet." };
  if (!limits.signIn.check(await clientKey())) return { status: "error", message: "Too many sign-in emails. Wait a few minutes, then try again." };
  const parsed = Email.safeParse(form.get("email"));
  if (!parsed.success) return { status: "error", message: "Enter a valid email address, like name@example.com." };
  const email = parsed.data;
  const domains = site.allowedEmailDomains as readonly string[];
  if (domains.length && !domains.includes(email.split("@")[1])) {
    return { status: "error", message: `Use your college email. Accepted: ${domains.map((d) => `@${d}`).join(", ")}.` };
  }
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const next = safeNext(String(form.get("next") ?? "/"));
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
  });
  if (error) {
    return {
      status: "error",
      message: error.status === 429 ? "Too many sign-in emails. Wait a few minutes, then try again." : "The sign-in email could not be sent. Try again in a minute.",
    };
  }
  return { status: "sent", message: email };
}

/** Pushes this browser's progress to the account and returns the merged result. */
export async function syncProgress(local: unknown): Promise<{ ok: true; progress: ProgressMap; batch: string | null } | { ok: false }> {
  const { sb, user } = await currentUser();
  if (!sb || !user) return { ok: false };
  const parsed = Map_.safeParse(local);
  const clean: ProgressMap = {};
  if (parsed.success) {
    for (const [key, rec] of Object.entries(parsed.data)) {
      const [subject, slug] = key.split("/");
      if (hasPage(subject, slug)) clean[key] = { ...rec, viva: undefined };
    }
  }
  const { data: rows, error } = await sb.from("step_progress").select("subject, experiment_slug, step, best_score, completed_at");
  if (error) return { ok: false };
  const server = rowsToMap(rows as ProgressRow[]);
  const merged = mergeProgress(clean, server);
  const toWrite = mapToRows(merged).filter((r) => r.step !== "viva");
  if (toWrite.length) {
    const { error: e2 } = await sb
      .from("step_progress")
      .upsert(toWrite.map((r) => ({ ...r, user_id: user.id })), { onConflict: "user_id,subject,experiment_slug,step" });
    if (e2) return { ok: false };
  }
  const { data: profile } = await sb.from("profiles").select("batch").eq("id", user.id).single();
  return { ok: true, progress: merged, batch: profile?.batch ?? null };
}

const Step = z.object({
  subject: z.string().regex(/^[a-z0-9-]{2,40}$/),
  slug: z.string().regex(/^[a-z0-9-]{2,60}$/),
  step: z.enum(["manual", "video", "quiz"]),
  score: z.number().int().min(0).max(5).optional(),
});

/** Saves one step. The viva step is never accepted here: only the viva server writes it. */
export async function saveStep(input: unknown): Promise<{ ok: boolean }> {
  const { sb, user } = await currentUser();
  if (!sb || !user) return { ok: false };
  const p = Step.safeParse(input);
  if (!p.success || !hasPage(p.data.subject, p.data.slug)) return { ok: false };
  const { subject, slug, step, score } = p.data;
  let best: number | null = null;
  if (step === "quiz") {
    const { data } = await sb.from("step_progress").select("best_score").match({ user_id: user.id, subject, experiment_slug: slug, step }).maybeSingle();
    best = Math.max(score ?? 0, Number(data?.best_score ?? 0));
  }
  const { error } = await sb
    .from("step_progress")
    .upsert({ user_id: user.id, subject, experiment_slug: slug, step, best_score: best }, { onConflict: "user_id,subject,experiment_slug,step", ignoreDuplicates: step !== "quiz" });
  return { ok: !error };
}

export async function saveBatch(batch: unknown): Promise<{ ok: boolean }> {
  const { sb, user } = await currentUser();
  if (!sb || !user) return { ok: false };
  const b = z.enum(site.batches).nullable().safeParse(batch);
  if (!b.success) return { ok: false };
  const { error } = await sb.from("profiles").update({ batch: b.data }).eq("id", user.id);
  return { ok: !error };
}

export type DeleteState = { status: "idle" | "error"; message?: string };

/** Deletes the auth user; every table cascades from it (tested in tests/db/rls.test.ts). */
export async function deleteAccount(_prev: DeleteState, form: FormData): Promise<DeleteState> {
  const { sb, user } = await currentUser();
  if (!sb || !user) return { status: "error", message: "You are not signed in." };
  if (String(form.get("confirm") ?? "").trim().toLowerCase() !== "delete") {
    return { status: "error", message: "Type delete in the box to confirm." };
  }
  const { error } = await adminClient().auth.admin.deleteUser(user.id);
  if (error) return { status: "error", message: "Your account could not be deleted. Nothing was removed. Try again." };
  await sb.auth.signOut();
  redirect("/?deleted=1");
}
