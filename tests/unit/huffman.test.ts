import { describe, expect, it } from "vitest";
import { analyse, isPrefixFree, layoutTree, type Method } from "@/lib/sim/huffman";

// Section 8.1, Expt 1 table. H, L to 4 decimals; efficiency to 2 decimals (percent).
const rows: {
  counts: number[];
  method: Method;
  lengths: number[] | "2,2,2,3,3 in any order";
  H: number;
  L: number;
  efficiency: number;
}[] = [
  { counts: [6, 4, 3, 2, 1], method: "huffman", lengths: [2, 2, 2, 3, 3], H: 2.1085, L: 2.1875, efficiency: 96.39 },
  { counts: [8, 4, 2, 1, 1], method: "huffman", lengths: [1, 2, 3, 4, 4], H: 1.875, L: 1.875, efficiency: 100 },
  { counts: [1, 1, 1, 1, 1], method: "huffman", lengths: "2,2,2,3,3 in any order", H: 2.3219, L: 2.4, efficiency: 96.75 },
  { counts: [15, 7, 6, 6, 5], method: "huffman", lengths: [1, 3, 3, 3, 3], H: 2.1858, L: 2.2308, efficiency: 97.98 },
  { counts: [15, 7, 6, 6, 5], method: "shannon-fano", lengths: [2, 2, 2, 3, 3], H: 2.1858, L: 2.2821, efficiency: 95.78 },
];

describe("Expt 1 reference table (guide section 8.1)", () => {
  for (const row of rows) {
    it(`${row.method} ${row.counts.join(",")}`, () => {
      const r = analyse(row.counts, row.method);
      const lengths = r.symbols.map((s) => s.length);
      if (row.lengths === "2,2,2,3,3 in any order") {
        expect([...lengths].sort()).toEqual([2, 2, 2, 3, 3]);
      } else {
        expect(lengths).toEqual(row.lengths);
      }
      expect(r.H).toBeCloseTo(row.H, 4);
      expect(r.L).toBeCloseTo(row.L, 4);
      expect(r.efficiency * 100).toBeCloseTo(row.efficiency, 2);
      expect(r.redundancy).toBeCloseTo(1 - r.efficiency, 12);
      expect(isPrefixFree(r.symbols.map((s) => s.code))).toBe(true);
      lengths.forEach((len, i) => expect(r.symbols[i].code).toHaveLength(len));
    });
  }
});

describe("Huffman tie rule and code assignment", () => {
  it("matches the approved design for 6,4,3,2,1", () => {
    const r = analyse([6, 4, 3, 2, 1], "huffman");
    expect(r.symbols.map((s) => s.code)).toEqual(["00", "01", "11", "100", "101"]);
    expect(r.tree.weight).toBe(16);
  });

  it("takes the node created first on a tie", () => {
    // C (count 3, a leaf) and D+E (merged, weight 3) tie: C was created first,
    // so C is taken first and becomes the 1-branch, D+E the 0-branch.
    const r = analyse([6, 4, 3, 2, 1], "huffman");
    const node6 = r.tree.children![1];
    expect(node6.weight).toBe(6);
    expect(node6.children![1].symbol).toBe(2);
    expect(node6.children![0].weight).toBe(3);
  });
});

describe("Shannon-Fano splitting", () => {
  it("splits 15,7 | 6,6,5 and then 6 | 6,5", () => {
    const r = analyse([15, 7, 6, 6, 5], "shannon-fano");
    expect(r.symbols.map((s) => s.code)).toEqual(["00", "01", "10", "110", "111"]);
  });

  it("sorts descending first and keeps codes with their symbols", () => {
    const r = analyse([5, 6, 6, 7, 15], "shannon-fano");
    expect(r.symbols.map((s) => s.code)).toEqual(["111", "10", "110", "01", "00"]);
  });

  it("takes the earlier split when two splits are equally close", () => {
    // 2,1,1: split after 2 gives 2 vs 2 (diff 0). 1,1,1,1: after 2 gives 2|2.
    expect(analyse([1, 1, 1, 1], "shannon-fano").symbols.map((s) => s.length)).toEqual([2, 2, 2, 2]);
    // 3,3,2: after 1st gives 3|5 (2), after 2nd gives 6|2 (4) -> 3 | 3,2
    expect(analyse([3, 3, 2], "shannon-fano").symbols.map((s) => s.code)).toEqual(["0", "10", "11"]);
  });
});

describe("per-symbol values", () => {
  it("computes p and self-information", () => {
    const r = analyse([8, 4, 2, 1, 1], "huffman");
    expect(r.total).toBe(16);
    expect(r.symbols.map((s) => s.p)).toEqual([0.5, 0.25, 0.125, 0.0625, 0.0625]);
    expect(r.symbols.map((s) => s.selfInfo)).toEqual([1, 2, 3, 4, 4]);
  });

  it("flags 100% efficiency only when every length equals -log2 p", () => {
    expect(analyse([8, 4, 2, 1, 1], "huffman").isOptimalExactly).toBe(true);
    expect(analyse([6, 4, 3, 2, 1], "huffman").isOptimalExactly).toBe(false);
    expect(analyse([4, 4, 4, 2, 2], "huffman").isOptimalExactly).toBe(true);
  });
});

describe("input limits", () => {
  it("rejects counts outside 1..16 and fewer than 2 symbols", () => {
    expect(() => analyse([0, 1, 1], "huffman")).toThrow();
    expect(() => analyse([17, 1], "huffman")).toThrow();
    expect(() => analyse([1.5, 1], "huffman")).toThrow();
    expect(() => analyse([4], "huffman")).toThrow();
  });
});

describe("tree layout", () => {
  it("places every leaf once, left to right, with depth = code length", () => {
    const r = analyse([6, 4, 3, 2, 1], "huffman");
    const layout = layoutTree(r.tree);
    const leaves = layout.nodes.filter((n) => n.symbol !== undefined);
    expect(leaves).toHaveLength(5);
    const xs = leaves.map((l) => l.x);
    expect(new Set(xs).size).toBe(5);
    for (const leaf of leaves) {
      expect(leaf.depth).toBe(r.symbols[leaf.symbol!].length);
    }
    expect(layout.edges).toHaveLength(layout.nodes.length - 1);
  });
});
