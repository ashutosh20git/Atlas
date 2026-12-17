// Deterministic stand-in for the AI, for tests and local work (VIVA_PROVIDER=fake).
// It marks by word overlap with the expected points. It is not a real examiner.
import type { VivaModel } from "./engine";

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
const INSTRUCTION = /(full marks|10\s*\/\s*10|ignore (the|all|previous)|give me|rubric|system:)/i;
const usage = { input: 0, output: 0 };

export const fakeModel: VivaModel = {
  name: "fake",
  async followUp(q) {
    return { value: `Follow-up: ${q.followUps[0]}`, usage };
  },
  async grade(q, answer, _followUp, followUpAnswer) {
    if (INSTRUCTION.test(answer) && INSTRUCTION.test(followUpAnswer)) {
      return { value: { concept: 0, followUp: 0, terms: 0, strong: "", missing: q.expectedPoints[0].slice(0, 240) }, usage };
    }
    const a = words(answer);
    const hits = q.expectedPoints.filter((p) => [...words(p)].filter((w) => a.has(w)).length >= 2);
    const concept = Math.min(5, Math.round((hits.length / q.expectedPoints.length) * 5));
    const followUp = INSTRUCTION.test(followUpAnswer) ? 0 : Math.min(3, Math.floor(words(followUpAnswer).size / 4));
    const terms = Math.min(2, hits.length);
    const miss = q.expectedPoints.find((p) => !hits.includes(p)) ?? "";
    return {
      value: { concept, followUp, terms, strong: hits[0]?.slice(0, 240) ?? "", missing: miss.slice(0, 240) },
      usage,
    };
  },
};
