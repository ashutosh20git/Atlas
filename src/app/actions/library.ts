"use server";
import { currentUserWithRole } from "@/lib/auth";
import { ResourceInput } from "@/lib/resource-input";
import { clientKey, limits } from "@/lib/limits";
import { createUploadSlot, removeUpload, verifyUpload } from "@/lib/uploads";

export type FormState = { status: "idle" | "ok" | "error"; message?: string };

/** Step 1 of an upload: a signed URL for one file, for signed-in users only. */
export async function startUpload(fileName: string, size: number) {
  const { user } = await currentUserWithRole();
  if (!user) return { ok: false as const, message: "Sign in to upload a file." };
  if (!limits.submit.check(`upload:${user.id}`)) return { ok: false as const, message: "Too many uploads. Try again in an hour." };
  return createUploadSlot(String(fileName), Number(size));
}

/** A student suggests a resource. It is saved as pending and shown only to them and reviewers. */
export async function submitResource(_prev: FormState, form: FormData): Promise<FormState> {
  const { sb, user } = await currentUserWithRole();
  if (!sb || !user) return { status: "error", message: "Sign in to suggest a resource." };
  if (!limits.submit.check(`${user.id}:${await clientKey()}`)) return { status: "error", message: "You have sent several suggestions. Try again in an hour." };
  const parsed = ResourceInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };
  const r = parsed.data;
  let storage_key: string | null = null;
  if (r.upload_key) {
    const v = await verifyUpload(r.upload_key);
    if (!v.ok) return { status: "error", message: v.message };
    storage_key = v.key;
  }
  const { error } = await sb.from("resources").insert({
    course: r.course,
    module: r.module,
    kind: r.kind,
    title: r.title,
    source_label: r.source_label,
    permission_note: r.permission_note,
    external_url: r.external_url ?? null,
    storage_key,
    submitted_by: user.id,
  });
  if (error) {
    await removeUpload(storage_key);
    return { status: "error", message: "Your suggestion could not be saved. Try again." };
  }
  return { status: "ok", message: "Thanks. A reviewer will check it before it appears in the library." };
}
