import { z } from "zod";

// One schema for every content file. A file that fails these checks fails the build,
// because content is parsed when pages are prerendered (see src/lib/content/index.ts).

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lower-case words joined by hyphens");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const Review = z.discriminatedUnion("status", [
  z.object({ status: z.literal("draft") }),
  z.object({ status: z.literal("reviewed"), by: z.string().min(3), on: isoDate }),
]);
export type Review = z.infer<typeof Review>;

export const QuizQuestion = z
  .object({
    id: slug,
    prompt: z.string().min(10),
    options: z.array(z.object({ id: z.string().min(1), text: z.string().min(1) })).min(3).max(4),
    answerId: z.string(),
    explanation: z.string().min(20),
    topic: z.string().min(3),
  })
  .refine((q) => q.options.some((o) => o.id === q.answerId), { message: "answerId must match an option" })
  .refine((q) => new Set(q.options.map((o) => o.id)).size === q.options.length, {
    message: "Option ids must be unique",
  });
export type QuizQuestion = z.infer<typeof QuizQuestion>;

export const Quiz = z
  .array(QuizQuestion)
  .length(5, "Each experiment has exactly 5 quiz questions")
  .refine((qs) => new Set(qs.map((q) => q.id)).size === qs.length, { message: "Quiz ids must be unique" });

export const VivaQuestion = z.object({
  id: slug,
  level: z.enum(["basic", "working", "application"]),
  prompt: z.string().min(10),
  expectedPoints: z.array(z.string().min(5)).min(2).max(4),
  commonMistakes: z.array(z.string().min(5)),
  followUps: z.array(z.string().min(10)).min(2),
  readNext: z.object({ label: z.string().min(3), href: z.string().min(1) }),
});
export type VivaQuestion = z.infer<typeof VivaQuestion>;

export const VivaBank = z
  .array(VivaQuestion)
  .refine((qs) => new Set(qs.map((q) => q.id)).size === qs.length, { message: "Viva ids must be unique" })
  .refine(
    (qs) => {
      const n = (l: string) => qs.filter((q) => q.level === l).length;
      return n("basic") >= 4 && n("working") >= 5 && n("application") >= 3;
    },
    { message: "Viva bank needs at least 4 basic, 5 working and 3 application questions" },
  );

export const ExperimentMeta = z.object({
  subject: slug,
  slug,
  number: z.number().int().min(1).max(12),
  title: z.string().min(3),
  shortTitle: z.string().min(3),
  courseCode: z.string().regex(/^\d{4}PC\d{2}$/),
  modules: z.array(z.number().int().min(1).max(4)).min(1),
  co: z.string().regex(/^CO\d$/),
  tools: z.string().min(3),
  review: Review,
  /** Lines shown in the Formulae block, in code font. */
  formulae: z.array(z.string().min(3)).min(1),
  /** Unlisted YouTube id. Absent until the team records one. */
  video: z
    .object({
      youtubeId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
      timestamps: z.array(z.object({ at: z.string().regex(/^\d{1,2}:\d{2}$/), label: z.string().min(3) })),
    })
    .optional(),
  hasSimulation: z.boolean(),
  references: z.array(
    z.object({
      kind: z.enum(["textbook", "official", "course"]),
      label: z.string().min(3),
      detail: z.string().optional(),
      href: z.string().url().startsWith("https://").optional(),
    }),
  ),
});
export type ExperimentMeta = z.infer<typeof ExperimentMeta>;

export const ManualExports = z.object({
  aim: z.string().min(20),
  commonErrors: z.array(z.string().min(10)).min(2),
});

/** Blank marker in program.m: a trailing comment `%[blank: text]` blanks `text` on that line. */
export const BLANK_MARKER = /\s*%\[blank: ([^\]]+)\]\s*$/;
