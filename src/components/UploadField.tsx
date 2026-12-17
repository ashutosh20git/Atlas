"use client";
import { useId, useState } from "react";
import { startUpload } from "@/app/actions/library";
import { MAX_UPLOAD_BYTES, UPLOAD_ACCEPT } from "@/lib/file-type";
import { browserClient } from "@/lib/supabase/browser";

/**
 * Sends the chosen file straight to private storage with a one-time URL, then puts the
 * storage key in a hidden field. The server checks the file's bytes when the form is sent.
 */
export function UploadField({ name = "upload_key" }: { name?: string }) {
  const id = useId();
  const [state, setState] = useState<{ status: "idle" | "uploading" | "done" | "error"; message?: string; key?: string }>({ status: "idle" });
  const onChange = async (file: File | undefined) => {
    if (!file) return setState({ status: "idle" });
    if (file.size > MAX_UPLOAD_BYTES) return setState({ status: "error", message: "Files can be at most 20 MB." });
    setState({ status: "uploading" });
    const slot = await startUpload(file.name, file.size);
    if (!slot.ok) return setState({ status: "error", message: slot.message });
    const sb = browserClient();
    const up = await sb?.storage.from("resources").uploadToSignedUrl(slot.key, slot.token, file, { upsert: false });
    if (!up || up.error) return setState({ status: "error", message: "The upload failed. Check your connection and try again." });
    setState({ status: "done", key: slot.key, message: `${file.name} uploaded.` });
  };
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        Or upload a file
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted">PDF, PPTX or PNG, at most 20 MB.</p>
      <input
        id={id}
        type="file"
        accept={UPLOAD_ACCEPT}
        aria-describedby={`${id}-hint ${id}-status`}
        onChange={(e) => onChange(e.target.files?.[0])}
        className="mt-1 block min-h-11 w-full text-sm file:mr-3 file:min-h-11 file:rounded-sm file:border file:border-control file:bg-page file:px-4"
      />
      <input type="hidden" name={name} value={state.key ?? ""} />
      <p id={`${id}-status`} aria-live="polite" className={`mt-1 text-sm ${state.status === "error" ? "rounded-sm bg-error px-3 py-2" : "text-muted"}`}>
        {state.status === "uploading" ? "Uploading…" : state.message ?? ""}
      </p>
    </div>
  );
}
