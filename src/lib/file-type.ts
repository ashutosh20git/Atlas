// Upload type check by content, not by file name (guide 11). PDF, PPTX and PNG only.

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export type UploadKind = "pdf" | "pptx" | "png";
export const UPLOAD_EXT: Record<UploadKind, string> = { pdf: "pdf", pptx: "pptx", png: "png" };
export const UPLOAD_ACCEPT = ".pdf,.pptx,.png,application/pdf,image/png,application/vnd.openxmlformats-officedocument.presentationml.presentation";

const startsWith = (b: Uint8Array, sig: readonly number[]) => sig.every((v, i) => b[i] === v);

function includesAscii(b: Uint8Array, text: string): boolean {
  const t = new TextEncoder().encode(text);
  outer: for (let i = 0; i + t.length <= b.length; i++) {
    for (let j = 0; j < t.length; j++) if (b[i + j] !== t[j]) continue outer;
    return true;
  }
  return false;
}

/** Looks at the bytes. A PPTX is a ZIP whose entries include [Content_Types].xml and ppt/. */
export function sniffFile(b: Uint8Array): UploadKind | null {
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) && includesAscii(b, "[Content_Types].xml") && includesAscii(b, "ppt/")) return "pptx";
  return null;
}
