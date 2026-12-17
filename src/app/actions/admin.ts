"use server";
// Admin and reviewer actions. Each one verifies the user and role on the server first;
// table writes go through the user's own client so RLS applies as a second check.
import { updateTag } from "next/cache";
import { z } from "zod";
import { subjects } from "@content/subjects";
import { currentUserWithRole, isStaff, type Role } from "@/lib/auth";
import { ResourceInput } from "@/lib/resource-input";
import { parseTimetableCsv, type CsvError } from "@/lib/timetable-csv";
import { adminClient } from "@/lib/supabase/admin";
import { removeUpload, verifyUpload } from "@/lib/uploads";

export type AdminState = { status: "idle" | "ok" | "error"; message?: string; errors?: CsvError[] };

const knownExperiments = () => new Set(subjects.flatMap((s) => s.experiments.map((e) => `${s.slug}/${e.slug}`)));
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

async function requireRole(roles: Role[]) {
  const ctx = await currentUserWithRole();
  if (!ctx.sb || !ctx.user || !ctx.role || !roles.includes(ctx.role)) return null;
  return ctx as typeof ctx & { sb: NonNullable<typeof ctx.sb>; user: NonNullable<typeof ctx.user>; role: Role };
}

/** CSV import. All rows are checked first; nothing is written if any row is wrong. */
export async function importTimetable(_prev: AdminState, form: FormData): Promise<AdminState> {
  const ctx = await requireRole(["admin"]);
  if (!ctx) return { status: "error", message: "Only admins can change the timetable." };
  const file = form.get("file");
  const pasted = String(form.get("csv") ?? "");
  const text = file instanceof File && file.size > 0 ? (file.size > 200_000 ? "" : await file.text()) : pasted;
  if (!text.trim()) return { status: "error", message: "Choose a CSV file of at most 200 KB, or paste the rows." };
  const { rows, errors } = parseTimetableCsv(text, knownExperiments());
  if (errors.length) return { status: "error", message: `Nothing was imported. Fix ${errors.length === 1 ? "this row" : `these ${errors.length} rows`} and try again.`, errors };
  const { error } = await ctx.sb.from("practical_slots").upsert(rows.map((r) => ({ ...r, is_sample: false })), { onConflict: "batch,subject,experiment_slug" });
  if (error) return { status: "error", message: `Nothing was imported: ${error.message}` };
  updateTag("timetable");
  return { status: "ok", message: `Imported ${rows.length} ${rows.length === 1 ? "row" : "rows"}. Existing rows for the same batch and experiment were replaced.` };
}

export async function addSlot(_prev: AdminState, form: FormData): Promise<AdminState> {
  const line = ["batch", "subject_slug", "starts_at", "ends_at"].map((k) => String(form.get(k) ?? "").trim());
  const [batch, subjectSlug, s, e] = line;
  const [subject, slug] = subjectSlug.split("/");
  const csv = `batch,subject,experiment_slug,starts_at,ends_at\n${[batch, subject, slug, s.replace("T", " "), e.replace("T", " ")].map((v) => `"${(v ?? "").replace(/"/g, '""')}"`).join(",")}`;
  const fd = new FormData();
  fd.set("csv", csv);
  return importTimetable(_prev, fd);
}

export async function deleteSlot(id: string): Promise<{ ok: boolean }> {
  const ctx = await requireRole(["admin"]);
  if (!ctx || !z.string().uuid().safeParse(id).success) return { ok: false };
  const { error } = await ctx.sb.from("practical_slots").delete().eq("id", id);
  if (!error) updateTag("timetable");
  return { ok: !error };
}

export async function deleteSampleSlots(): Promise<{ ok: boolean }> {
  const ctx = await requireRole(["admin"]);
  if (!ctx) return { ok: false };
  const { error } = await ctx.sb.from("practical_slots").delete().eq("is_sample", true);
  if (!error) updateTag("timetable");
  return { ok: !error };
}

/** A reviewer or admin adds a resource directly. It is approved under their name. */
export async function addResource(_prev: AdminState, form: FormData): Promise<AdminState> {
  const ctx = await requireRole(["reviewer", "admin"]);
  if (!ctx) return { status: "error", message: "Only reviewers and admins can add resources." };
  const parsed = ResourceInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };
  const r = parsed.data;
  let storage_key: string | null = null;
  if (r.upload_key) {
    const v = await verifyUpload(r.upload_key);
    if (!v.ok) return { status: "error", message: v.message };
    storage_key = v.key;
  }
  const { data: profile } = await ctx.sb.from("profiles").select("display_name").eq("id", ctx.user.id).single();
  const checkedBy = profile?.display_name || ctx.user.email || "Reviewer";
  const { data, error } = await ctx.sb
    .from("resources")
    .insert({
      course: r.course,
      module: r.module,
      kind: r.kind,
      title: r.title,
      source_label: r.source_label,
      permission_note: r.permission_note,
      external_url: r.external_url ?? null,
      storage_key,
      submitted_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    await removeUpload(storage_key);
    return { status: "error", message: "The resource could not be saved. Try again." };
  }
  const { error: e2 } = await ctx.sb.from("resources").update({ status: "approved", checked_by: checkedBy, checked_on: today() }).eq("id", data.id);
  if (e2) return { status: "error", message: "Saved as pending, but it could not be approved. Approve it from the list below." };
  updateTag("resources");
  return { status: "ok", message: `Added "${r.title}". It is now in the library.` };
}

export async function decideResource(id: string, decision: "approved" | "rejected"): Promise<{ ok: boolean }> {
  const ctx = await requireRole(["reviewer", "admin"]);
  if (!ctx || !z.string().uuid().safeParse(id).success || !["approved", "rejected"].includes(decision)) return { ok: false };
  const { data: profile } = await ctx.sb.from("profiles").select("display_name").eq("id", ctx.user.id).single();
  const { error } = await ctx.sb
    .from("resources")
    .update({ status: decision, checked_by: profile?.display_name || ctx.user.email || "Reviewer", checked_on: today() })
    .eq("id", id);
  if (!error) updateTag("resources");
  return { ok: !error };
}

export async function deleteResource(id: string): Promise<{ ok: boolean }> {
  const ctx = await requireRole(["reviewer", "admin"]);
  if (!ctx || !z.string().uuid().safeParse(id).success) return { ok: false };
  const { data } = await ctx.sb.from("resources").select("storage_key").eq("id", id).single();
  const { error } = await ctx.sb.from("resources").delete().eq("id", id);
  if (error) return { ok: false };
  await removeUpload(data?.storage_key ?? null);
  updateTag("resources");
  return { ok: true };
}

/** Admins set roles by email. An admin cannot remove their own admin role, so the site always keeps one. */
export async function setRole(_prev: AdminState, form: FormData): Promise<AdminState> {
  const ctx = await requireRole(["admin"]);
  if (!ctx) return { status: "error", message: "Only admins can change roles." };
  const p = z
    .object({ email: z.string().trim().toLowerCase().email(), role: z.enum(["student", "contributor", "reviewer", "admin"]) })
    .safeParse({ email: form.get("email"), role: form.get("role") });
  if (!p.success) return { status: "error", message: "Enter the person's email and pick a role." };
  const admin = adminClient();
  let found: { id: string; email?: string } | undefined;
  for (let page = 1; page <= 20 && !found; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return { status: "error", message: "Could not look up users. Try again." };
    found = data.users.find((u) => u.email?.toLowerCase() === p.data.email);
    if (data.users.length < 1000) break;
  }
  if (!found) return { status: "error", message: `No account uses ${p.data.email}. They must sign in once first.` };
  if (found.id === ctx.user.id && p.data.role !== "admin") return { status: "error", message: "You cannot remove your own admin role. Ask another admin." };
  const { error } = await admin.from("user_roles").upsert({ user_id: found.id, role: p.data.role });
  if (error) return { status: "error", message: "The role could not be changed. Try again." };
  return { status: "ok", message: `${p.data.email} is now ${p.data.role === "admin" ? "an" : "a"} ${p.data.role}.` };
}

export async function isStaffUser(): Promise<boolean> {
  const { role } = await currentUserWithRole();
  return isStaff(role);
}
