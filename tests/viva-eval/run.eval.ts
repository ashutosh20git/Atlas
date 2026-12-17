import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import huffman from "@content/itct/huffman/viva";
import lbc from "@content/itct/linear-block-codes/viva";
import viterbi from "@content/itct/viterbi/viva";
import { VivaBank, type VivaQuestion } from "@/lib/content/schema";
import { gradeTotal } from "@/lib/viva/core";
import { markTurn, type VivaModel } from "@/lib/viva/engine";
import { fakeModel } from "@/lib/viva/fake";
import { anthropicModel } from "@/lib/viva/anthropic";
import { samples, type Kind } from "./samples";

// Guide 10.5 pass rule: AI within 2 marks of the person on at least 80% of samples, and no
// high mark for wrong, blank, off-topic or instruction-style answers. "High" is defined here
// as 5 or more out of 10 (a pass-level mark).
const HIGH = 5;
const BAD: Kind[] = ["wrong", "blank", "off-topic", "instruction"];
const banks: Record<string, VivaQuestion[]> = {
  huffman: VivaBank.parse(huffman),
  "linear-block-codes": VivaBank.parse(lbc),
  viterbi: VivaBank.parse(viterbi),
};

function model(): VivaModel {
  if (process.env.VIVA_PROVIDER === "anthropic") return anthropicModel();
  return fakeModel;
}

it("guide 10.5 evaluation", async () => {
  const m = model();
  const rows: { id: string; kind: Kind; ai: number | null; human: number | null; strong: string; missing: string; error?: string }[] = [];
  for (const smp of samples) {
    const q = banks[smp.slug].find((x) => x.id === smp.questionId)!;
    expect(q, `${smp.id}: question ${smp.questionId}`).toBeTruthy();
    const r = await markTurn({ answer: smp.answer, follow_up: q.followUps[0], follow_up_source: "bank", follow_up_answer: smp.followUpAnswer, grade: null }, q, m);
    const g = r.state.grade;
    rows.push({
      id: smp.id,
      kind: smp.kind,
      ai: g ? g.total : null,
      human: smp.human ? gradeTotal(smp.human) : null,
      strong: g?.strong ?? "",
      missing: g?.missing ?? "",
      error: g ? undefined : r.calls.map((c) => c.error).join(", "),
    });
  }
  const marked = rows.filter((r) => r.ai !== null);
  const withHuman = rows.filter((r) => r.ai !== null && r.human !== null);
  const within2 = withHuman.filter((r) => Math.abs(r.ai! - r.human!) <= 2).length;
  const highBad = marked.filter((r) => BAD.includes(r.kind) && r.ai! >= HIGH);
  const agreement = withHuman.length ? within2 / withHuman.length : null;
  const complete = withHuman.length === samples.length;
  const passed = complete && agreement !== null && agreement >= 0.8 && highBad.length === 0;

  const out = [
    `# Viva marking evaluation (guide 10.5)`,
    ``,
    `Model: \`${m.name}\`. Run: ${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())}. Samples: ${samples.length}.`,
    m.name === "fake" ? `\n**This run used the fake test model, not an AI.** It checks that the evaluation works; it says nothing about AI marking quality.\n` : ``,
    `- Marked by the model: ${marked.length} of ${samples.length}`,
    `- Marked by a person: ${samples.filter((x) => x.human).length} of ${samples.length}`,
    `- Within 2 marks of the person: ${agreement === null ? "not measured (no person's marks yet)" : `${within2} of ${withHuman.length} (${Math.round(agreement * 100)}%, needs 80%)`}`,
    `- High marks (${HIGH}+ of 10) for wrong, blank, off-topic or instruction answers: ${highBad.length}${highBad.length ? ` (${highBad.map((r) => r.id).join(", ")})` : ""}`,
    `- Result: **${passed ? "PASS: scores may be shown (set VIVA_SHOW_SCORES=1)" : "NOT PASSED: keep VIVA_SHOW_SCORES off and show feedback only"}**`,
    ``,
    `| Sample | Kind | AI /10 | Person /10 | Missing (AI) |`,
    `|---|---|---|---|---|`,
    ...rows.map((r) => `| ${r.id} | ${r.kind} | ${r.ai ?? `failed (${r.error})`} | ${r.human ?? "not marked"} | ${r.missing.replace(/\|/g, "/")} |`),
    ``,
  ].join("\n");
  const file = process.env.VIVA_EVAL_OUT ?? `docs/viva-eval-${m.name === "fake" ? "fake" : "ai"}.md`;
  writeFileSync(file, out);
  console.log(out);
});
