import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { MDXContent } from "mdx/types";
import { subjects, type SubjectSyllabus } from "@content/subjects";
import * as huffmanManual from "@content/itct/huffman/manual.mdx";
import huffmanMeta from "@content/itct/huffman/meta";
import huffmanQuiz from "@content/itct/huffman/quiz";
import huffmanViva from "@content/itct/huffman/viva";
import { ExperimentMeta, ManualExports, Quiz, VivaBank, type QuizQuestion, type VivaQuestion } from "./schema";
import { parseProgram, type ParsedProgram } from "./program";

export type Experiment = {
  meta: ExperimentMeta;
  Manual: MDXContent;
  aim: string;
  commonErrors: string[];
  quiz: QuizQuestion[];
  viva: VivaQuestion[];
  program: ParsedProgram | null;
};

type Raw = {
  meta: unknown;
  manual: { default: MDXContent; aim?: unknown; commonErrors?: unknown };
  quiz: unknown;
  viva: unknown;
  programPath?: string;
};

// Every finished experiment is listed here. Parsing runs when the module loads, so a
// broken content file stops `next build` (and the content unit test) with the Zod error.
const raw: Raw[] = [
  { meta: huffmanMeta, manual: huffmanManual, quiz: huffmanQuiz, viva: huffmanViva, programPath: "itct/huffman/program.m" },
];

function load(r: Raw): Experiment {
  const meta = ExperimentMeta.parse(r.meta);
  const where = `${meta.subject}/${meta.slug}`;
  try {
    const manual = ManualExports.parse({ aim: r.manual.aim, commonErrors: r.manual.commonErrors });
    const program = r.programPath
      ? parseProgram(readFileSync(path.join(process.cwd(), "content", r.programPath), "utf8"))
      : null;
    return {
      meta,
      Manual: r.manual.default,
      aim: manual.aim,
      commonErrors: manual.commonErrors,
      quiz: Quiz.parse(r.quiz),
      viva: VivaBank.parse(r.viva),
      program,
    };
  } catch (e) {
    throw new Error(`Content error in content/${where}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const experiments = raw.map(load);

for (const e of experiments) {
  const s = subjects.find((x) => x.slug === e.meta.subject);
  const listed = s?.experiments.find((x) => x.slug === e.meta.slug);
  if (!s || !listed || listed.number !== e.meta.number || s.courseCode !== e.meta.courseCode || listed.co !== e.meta.co) {
    throw new Error(`content/${e.meta.subject}/${e.meta.slug}: meta does not match content/subjects.ts`);
  }
}

export function getExperiment(subject: string, slug: string): Experiment | undefined {
  return experiments.find((e) => e.meta.subject === subject && e.meta.slug === slug);
}

export function hasPage(subject: string, slug: string): boolean {
  return experiments.some((e) => e.meta.subject === subject && e.meta.slug === slug);
}

/** Subjects with at least one finished page. Others stay out of every menu. */
export function visibleSubjects(): SubjectSyllabus[] {
  return subjects.filter((s) => s.experiments.some((x) => hasPage(s.slug, x.slug)));
}

export function getSubject(slug: string): SubjectSyllabus | undefined {
  return visibleSubjects().find((s) => s.slug === slug);
}

export function allExperimentParams(): { subject: string; slug: string }[] {
  return experiments.map((e) => ({ subject: e.meta.subject, slug: e.meta.slug }));
}

/** Which steps count for an experiment (guide 6.1): no video, no video step. */
export function stepsFor(subject: string, slug: string): ("manual" | "video" | "quiz" | "viva")[] {
  const e = getExperiment(subject, slug);
  if (!e) return [];
  return e.meta.video ? ["manual", "video", "quiz", "viva"] : ["manual", "quiz", "viva"];
}
