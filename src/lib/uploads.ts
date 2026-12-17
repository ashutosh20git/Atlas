import "server-only";
import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_BYTES, sniffFile, type UploadKind } from "./file-type";
import { adminClient } from "./supabase/admin";

export const BUCKET = "resources";
const KEY = /^(pending|files)\/[0-9a-f-]{36}\.(pdf|pptx|png)$/;

/** A one-time upload URL for a new random key. The browser sends the file straight to storage. */
export async function createUploadSlot(fileName: string, size: number) {
  const ext = fileName.toLowerCase().match(/\.(pdf|pptx|png)$/)?.[1] as UploadKind | undefined;
  if (!ext) return { ok: false as const, message: "Upload a PDF, PPTX or PNG file." };
  if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_BYTES) return { ok: false as const, message: "Files can be at most 20 MB." };
  const key = `pending/${randomUUID()}.${ext}`;
  const { data, error } = await adminClient().storage.from(BUCKET).createSignedUploadUrl(key);
  if (error || !data) return { ok: false as const, message: "The upload could not be started. Try again." };
  return { ok: true as const, key, token: data.token };
}

/**
 * Checks an uploaded object by its bytes and size before it is attached to a resource.
 * Anything that fails is deleted. Returns the final key under files/.
 */
export async function verifyUpload(key: string): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  if (!KEY.test(key) || !key.startsWith("pending/")) return { ok: false, message: "That upload is not valid. Upload the file again." };
  const storage = adminClient().storage.from(BUCKET);
  const { data, error } = await storage.download(key);
  if (error || !data) return { ok: false, message: "The uploaded file was not found. Upload it again." };
  const bytes = new Uint8Array(await data.arrayBuffer());
  const kind = sniffFile(bytes);
  const ext = key.split(".").pop();
  if (bytes.length > MAX_UPLOAD_BYTES || kind === null || kind !== ext) {
    await storage.remove([key]);
    return { ok: false, message: "The file is not a valid PDF, PPTX or PNG of at most 20 MB, so it was removed." };
  }
  const finalKey = key.replace(/^pending\//, "files/");
  const moved = await storage.move(key, finalKey);
  if (moved.error) return { ok: false, message: "The file could not be saved. Try again." };
  return { ok: true, key: finalKey };
}

export async function removeUpload(key: string | null) {
  if (key && KEY.test(key)) await adminClient().storage.from(BUCKET).remove([key]);
}
