import { describe, expect, it } from "vitest";
import { mergeProgress, rowsToMap, mapToRows, type ProgressMap } from "@/lib/progress-core";

describe("merging progress made before sign-in (guide 13, phase 2)", () => {
  it("keeps steps from both sides", () => {
    const local: ProgressMap = { "itct/huffman": { manual: { at: "2027-01-01T00:00:00.000Z" } } };
    const server: ProgressMap = { "itct/huffman": { quiz: { at: "2027-01-02T00:00:00.000Z", best: 4 } } };
    expect(mergeProgress(local, server)).toEqual({
      "itct/huffman": { manual: { at: "2027-01-01T00:00:00.000Z" }, quiz: { at: "2027-01-02T00:00:00.000Z", best: 4 } },
    });
  });
  it("keeps the best quiz score and the earliest completion time", () => {
    const local: ProgressMap = { "itct/huffman": { quiz: { at: "2027-01-03T00:00:00.000Z", best: 5 }, manual: { at: "2027-01-05T00:00:00.000Z" } } };
    const server: ProgressMap = { "itct/huffman": { quiz: { at: "2027-01-02T00:00:00.000Z", best: 3 }, manual: { at: "2027-01-01T00:00:00.000Z" } } };
    const m = mergeProgress(local, server)["itct/huffman"];
    expect(m.quiz).toEqual({ at: "2027-01-02T00:00:00.000Z", best: 5 });
    expect(m.manual).toEqual({ at: "2027-01-01T00:00:00.000Z" });
  });
  it("never takes the viva step from the browser", () => {
    const local: ProgressMap = { "itct/huffman": { viva: { at: "2027-01-01T00:00:00.000Z", best: 10 } } };
    expect(mergeProgress(local, {})).toEqual({});
    const server: ProgressMap = { "itct/huffman": { viva: { at: "2027-01-01T00:00:00.000Z", best: 6 } } };
    expect(mergeProgress(local, server)["itct/huffman"].viva).toEqual({ at: "2027-01-01T00:00:00.000Z", best: 6 });
  });
  it("converts to and from database rows", () => {
    const map: ProgressMap = { "itct/huffman": { manual: { at: "2027-01-01T00:00:00.000Z" }, quiz: { at: "2027-01-02T00:00:00.000Z", best: 4 } } };
    const rows = mapToRows(map);
    expect(rows).toContainEqual({ subject: "itct", experiment_slug: "huffman", step: "quiz", best_score: 4, completed_at: "2027-01-02T00:00:00.000Z" });
    expect(rowsToMap(rows)).toEqual(map);
  });
});
