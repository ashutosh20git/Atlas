import { z } from "zod";
import { libraryCourses } from "@content/library";

// Shared by the student suggestion form and the admin form. Source and permission are required (guide 11).
export const ResourceInput = z
  .object({
    course: z.enum(libraryCourses.map((c) => c.slug) as [string, ...string[]]),
    module: z.coerce.number().int().min(1).max(4),
    kind: z.enum(["notes", "slides", "past_paper", "assignment", "lab_manual"]),
    title: z.string().trim().min(3, "Give a title of at least 3 characters.").max(160),
    source_label: z.string().trim().min(3, "Say where this comes from, for example 'SPPU paper, May 2024, 304181'.").max(200),
    permission_note: z.string().trim().min(5, "Say why it may be shared here, for example 'Own notes' or 'Public link on the college site'.").max(300),
    external_url: z.string().trim().url("Use a full link starting with https://").startsWith("https://", "Use a link starting with https://").max(500).optional().or(z.literal("").transform(() => undefined)),
    upload_key: z.string().optional().or(z.literal("").transform(() => undefined)),
  })
  .refine((r) => Boolean(r.external_url) !== Boolean(r.upload_key), { message: "Give either a link or a file, not both.", path: ["external_url"] });
