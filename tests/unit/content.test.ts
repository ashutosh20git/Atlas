import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { subjects } from "@content/subjects";
import { sampleTimetable } from "@content/timetable.sample";
import huffmanMeta from "@content/itct/huffman/meta";
import huffmanQuiz from "@content/itct/huffman/quiz";
import huffmanViva from "@content/itct/huffman/viva";
import { ExperimentMeta, Quiz, VivaBank } from "@/lib/content/schema";
import { blankMatches, parseProgram } from "@/lib/content/program";

// Manual exports (aim, commonErrors) are checked by `next build`, which compiles the MDX.
describe("ITCT Expt 1 content", () => {
  it("meta, quiz and viva pass their schemas", () => {
    expect(() => ExperimentMeta.parse(huffmanMeta)).not.toThrow();
    expect(() => Quiz.parse(huffmanQuiz)).not.toThrow();
    expect(() => VivaBank.parse(huffmanViva)).not.toThrow();
  });

  it("starts as draft", () => {
    expect(huffmanMeta.review.status).toBe("draft");
  });

  it("matches the syllabus entry", () => {
    const listed = subjects.find((s) => s.slug === "itct")!.experiments.find((e) => e.slug === "huffman")!;
    expect(listed.number).toBe(huffmanMeta.number);
    expect(listed.co).toBe(huffmanMeta.co);
  });

  it("program.m blanks all resolve and the full program keeps them", () => {
    const parsed = parseProgram(readFileSync("content/itct/huffman/program.m", "utf8"));
    expect(parsed.answers.length).toBeGreaterThanOrEqual(3);
    expect(parsed.full).not.toContain("%[blank:");
    for (const a of parsed.answers) expect(parsed.full).toContain(a);
    expect(parsed.lines[parsed.mainStart][0]).toEqual({ kind: "text", text: "% Main program" });
  });
});

describe("schemas reject broken content", () => {
  it("rejects a quiz with 4 questions", () => {
    expect(() => Quiz.parse(huffmanQuiz.slice(0, 4))).toThrow();
  });
  it("rejects an answerId with no option", () => {
    const bad = huffmanQuiz.map((q, i) => (i === 0 ? { ...q, answerId: "z" } : q));
    expect(() => Quiz.parse(bad)).toThrow();
  });
  it("rejects a viva bank short of application questions", () => {
    expect(() => VivaBank.parse(huffmanViva.filter((q) => q.level !== "application"))).toThrow();
  });
  it("rejects a reviewed status with no reviewer", () => {
    expect(() => ExperimentMeta.parse({ ...huffmanMeta, review: { status: "reviewed" } })).toThrow();
  });
});

describe("program blanks", () => {
  it("splits a marked line and ignores spacing when checking", () => {
    const p = parseProgram("x = y + 1; % note %[blank: y + 1]\n");
    expect(p.lines[0]).toEqual([
      { kind: "text", text: "x = " },
      { kind: "blank", id: 0, answer: "y + 1" },
      { kind: "text", text: "; % note" },
    ]);
    expect(p.full).toBe("x = y + 1; % note\n");
    expect(blankMatches("y+1", "y + 1")).toBe(true);
    expect(blankMatches(" ", "y + 1")).toBe(false);
  });
  it("throws when the blank text is not on the line", () => {
    expect(() => parseProgram("x = 1; %[blank: y]")).toThrow();
  });
});

describe("sample timetable", () => {
  it("has 8 ITCT slots per batch, each marked as sample, ending after it starts", () => {
    for (const b of ["B1", "B2", "B3"]) {
      expect(sampleTimetable.filter((s) => s.batch === b)).toHaveLength(8);
    }
    for (const s of sampleTimetable) {
      expect(s.isSample).toBe(true);
      expect(Date.parse(s.endsAt)).toBeGreaterThan(Date.parse(s.startsAt));
    }
  });
});
