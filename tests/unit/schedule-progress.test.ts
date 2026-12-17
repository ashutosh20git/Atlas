import { describe, expect, it } from "vitest";
import { formatLong, formatShort, nextPractical, type SlotLike } from "@/lib/schedule";
import { QUIZ_PASS, summarise, type StepRecord } from "@/lib/progress-core";

const slots: SlotLike[] = [
  { batch: "B2", subject: "itct", experimentSlug: "dmc", startsAt: "2027-01-19T04:45:00.000Z", endsAt: "2027-01-19T06:45:00.000Z" },
  { batch: "B2", subject: "itct", experimentSlug: "huffman", startsAt: "2027-01-12T04:45:00.000Z", endsAt: "2027-01-12T06:45:00.000Z" },
  { batch: "B1", subject: "itct", experimentSlug: "huffman", startsAt: "2027-01-11T04:45:00.000Z", endsAt: "2027-01-11T06:45:00.000Z" },
];

describe("next practical (guide 6.1)", () => {
  it("is the earliest slot for the batch that has not ended", () => {
    expect(nextPractical(slots, "B2", new Date("2027-01-10T00:00:00Z"))?.experimentSlug).toBe("huffman");
  });
  it("still shows a practical that is under way", () => {
    expect(nextPractical(slots, "B2", new Date("2027-01-12T05:00:00Z"))?.experimentSlug).toBe("huffman");
  });
  it("moves on once it has ended", () => {
    expect(nextPractical(slots, "B2", new Date("2027-01-12T06:45:00Z"))?.experimentSlug).toBe("dmc");
  });
  it("returns nothing when all have ended or the batch has none", () => {
    expect(nextPractical(slots, "B2", new Date("2027-02-01T00:00:00Z"))).toBeUndefined();
    expect(nextPractical(slots, "B3", new Date("2027-01-01T00:00:00Z"))).toBeUndefined();
  });
  it("formats in Asia/Kolkata time", () => {
    // 04:45 UTC is 10:15 IST. 20:00 UTC on the 11th is already the 12th in India.
    expect(formatLong("2027-01-12T04:45:00.000Z")).toBe("Tuesday 12 January, 10:15");
    expect(formatShort("2027-01-11T20:00:00.000Z")).toBe("Tue 12 Jan");
  });
});

describe("preparation summary", () => {
  const steps = ["manual", "quiz", "viva"] as const;
  it("counts only the steps that exist", () => {
    const s = summarise([...steps], {});
    expect(s).toMatchObject({ total: 3, doneCount: 0, left: ["manual", "quiz", "viva"], next: "manual" });
  });
  it("needs a passing quiz score to count the quiz", () => {
    const rec: StepRecord = { manual: { at: "x" }, quiz: { at: "x", best: QUIZ_PASS - 1 } };
    expect(summarise([...steps], rec)).toMatchObject({ doneCount: 1, next: "quiz" });
    rec.quiz = { at: "x", best: QUIZ_PASS };
    expect(summarise([...steps], rec)).toMatchObject({ doneCount: 2, next: "viva", left: ["viva"] });
  });
  it("ignores a stored video step when the experiment has no video", () => {
    expect(summarise([...steps], { video: { at: "x" } }).doneCount).toBe(0);
  });
  it("has no next step when everything is done", () => {
    const all: StepRecord = { manual: { at: "x" }, quiz: { at: "x", best: 5 }, viva: { at: "x" } };
    expect(summarise([...steps], all)).toMatchObject({ doneCount: 3, next: null });
  });
});
