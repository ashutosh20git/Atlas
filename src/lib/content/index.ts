import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { MDXContent } from "mdx/types";
import { experimentPages } from "@content/pages";
import { subjects, type SubjectSyllabus } from "@content/subjects";
import * as huffmanManual from "@content/itct/huffman/manual.mdx";
import huffmanMeta from "@content/itct/huffman/meta";
import huffmanQuiz from "@content/itct/huffman/quiz";
import huffmanViva from "@content/itct/huffman/viva";
import * as dmcManual from "@content/itct/dmc/manual.mdx";
import dmcMeta from "@content/itct/dmc/meta";
import dmcQuiz from "@content/itct/dmc/quiz";
import dmcViva from "@content/itct/dmc/viva";
import * as lbcManual from "@content/itct/linear-block-codes/manual.mdx";
import lbcMeta from "@content/itct/linear-block-codes/meta";
import lbcQuiz from "@content/itct/linear-block-codes/quiz";
import lbcViva from "@content/itct/linear-block-codes/viva";
import * as sreManual from "@content/itct/shift-register-encoder/manual.mdx";
import sreMeta from "@content/itct/shift-register-encoder/meta";
import sreQuiz from "@content/itct/shift-register-encoder/quiz";
import sreViva from "@content/itct/shift-register-encoder/viva";
import * as vitManual from "@content/itct/viterbi/manual.mdx";
import vitMeta from "@content/itct/viterbi/meta";
import vitQuiz from "@content/itct/viterbi/quiz";
import vitViva from "@content/itct/viterbi/viva";
import * as bchManual from "@content/itct/bch-rs/manual.mdx";
import bchMeta from "@content/itct/bch-rs/meta";
import bchQuiz from "@content/itct/bch-rs/quiz";
import bchViva from "@content/itct/bch-rs/viva";
import * as chainManual from "@content/itct/text-file-chain/manual.mdx";
import chainMeta from "@content/itct/text-file-chain/meta";
import chainQuiz from "@content/itct/text-file-chain/quiz";
import chainViva from "@content/itct/text-file-chain/viva";
import * as ldpcManual from "@content/itct/ldpc-5g/manual.mdx";
import ldpcMeta from "@content/itct/ldpc-5g/meta";
import ldpcQuiz from "@content/itct/ldpc-5g/quiz";
import ldpcViva from "@content/itct/ldpc-5g/viva";
import * as scrManual from "@content/pege/scr-vi/manual.mdx";
import scrMeta from "@content/pege/scr-vi/meta";
import scrQuiz from "@content/pege/scr-vi/quiz";
import scrViva from "@content/pege/scr-vi/viva";
import * as mosfetManual from "@content/pege/mosfet-vi/manual.mdx";
import mosfetMeta from "@content/pege/mosfet-vi/meta";
import mosfetQuiz from "@content/pege/mosfet-vi/quiz";
import mosfetViva from "@content/pege/mosfet-vi/viva";
import * as semiManual from "@content/pege/semi-converter/manual.mdx";
import semiMeta from "@content/pege/semi-converter/meta";
import semiQuiz from "@content/pege/semi-converter/quiz";
import semiViva from "@content/pege/semi-converter/viva";
import * as fullManual from "@content/pege/full-converter/manual.mdx";
import fullMeta from "@content/pege/full-converter/meta";
import fullQuiz from "@content/pege/full-converter/quiz";
import fullViva from "@content/pege/full-converter/viva";
import * as pwmManual from "@content/pege/pwm-inverter/manual.mdx";
import pwmMeta from "@content/pege/pwm-inverter/meta";
import pwmQuiz from "@content/pege/pwm-inverter/quiz";
import pwmViva from "@content/pege/pwm-inverter/viva";
import * as chopManual from "@content/pege/dc-chopper/manual.mdx";
import chopMeta from "@content/pege/dc-chopper/meta";
import chopQuiz from "@content/pege/dc-chopper/quiz";
import chopViva from "@content/pege/dc-chopper/viva";
import * as acrManual from "@content/pege/ac-regulator/manual.mdx";
import acrMeta from "@content/pege/ac-regulator/meta";
import acrQuiz from "@content/pege/ac-regulator/quiz";
import acrViva from "@content/pege/ac-regulator/viva";
import * as pvManual from "@content/pege/pv-array/manual.mdx";
import pvMeta from "@content/pege/pv-array/meta";
import pvQuiz from "@content/pege/pv-array/quiz";
import pvViva from "@content/pege/pv-array/viva";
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
  { meta: dmcMeta, manual: dmcManual, quiz: dmcQuiz, viva: dmcViva, programPath: "itct/dmc/program.m" },
  { meta: lbcMeta, manual: lbcManual, quiz: lbcQuiz, viva: lbcViva, programPath: "itct/linear-block-codes/program.m" },
  { meta: sreMeta, manual: sreManual, quiz: sreQuiz, viva: sreViva, programPath: "itct/shift-register-encoder/program.m" },
  { meta: vitMeta, manual: vitManual, quiz: vitQuiz, viva: vitViva, programPath: "itct/viterbi/program.m" },
  { meta: bchMeta, manual: bchManual, quiz: bchQuiz, viva: bchViva, programPath: "itct/bch-rs/program.m" },
  { meta: chainMeta, manual: chainManual, quiz: chainQuiz, viva: chainViva, programPath: "itct/text-file-chain/program.m" },
  { meta: ldpcMeta, manual: ldpcManual, quiz: ldpcQuiz, viva: ldpcViva },
  { meta: scrMeta, manual: scrManual, quiz: scrQuiz, viva: scrViva },
  { meta: mosfetMeta, manual: mosfetManual, quiz: mosfetQuiz, viva: mosfetViva },
  { meta: semiMeta, manual: semiManual, quiz: semiQuiz, viva: semiViva },
  { meta: fullMeta, manual: fullManual, quiz: fullQuiz, viva: fullViva },
  { meta: pwmMeta, manual: pwmManual, quiz: pwmQuiz, viva: pwmViva },
  { meta: chopMeta, manual: chopManual, quiz: chopQuiz, viva: chopViva },
  { meta: acrMeta, manual: acrManual, quiz: acrQuiz, viva: acrViva },
  { meta: pvMeta, manual: pvManual, quiz: pvQuiz, viva: pvViva },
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

// The proxy's 404 check reads content/pages.ts; keep it the same as the registry above.
{
  const registered = experiments.map((e) => `${e.meta.subject}/${e.meta.slug}`).sort().join(", ");
  const listed = [...experimentPages].sort().join(", ");
  if (registered !== listed) throw new Error(`content/pages.ts does not match the registered experiments.\nRegistered: ${registered}\nListed: ${listed}`);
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
