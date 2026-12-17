// Guide section 8.1, Expts 2 to 7. Every value below comes from the guide's tables.
import { describe, expect, it } from "vitest";
import { dmc } from "@/lib/sim/dmc";
import { lbc, P_ROWS } from "@/lib/sim/linear-block";
import { cyclicEncodeSteps } from "@/lib/sim/cyclic-encoder";
import { convEncode, viterbi } from "@/lib/sim/viterbi";
import { bchEncode, bchDecode, rsEncode, rsDecode, BCH_G } from "@/lib/sim/bch-rs";
import { gf } from "@/lib/sim/gf16";
import { runChain, mulberry32 } from "@/lib/sim/text-chain";

const bits = (s: string) => s.replace(/\s/g, "").split("").map(Number);
const str = (b: number[]) => b.join("");

describe("Expt 2, discrete memoryless channel", () => {
  const rows = [
    { px: [0.5, 0.5], ch: [[0.9, 0.1], [0.1, 0.9]], want: [1.0, 1.0, 1.469, 0.469, 0.469, 0.531] },
    { px: [0.6, 0.4], ch: [[0.8, 0.2], [0.3, 0.7]], want: [0.971, 0.971, 1.7566, 0.7857, 0.7857, 0.1853] },
  ];
  it.each(rows)("P(x) = $px", ({ px, ch, want }) => {
    const r = dmc(px, ch);
    const got = [r.HX, r.HY, r.HXY, r.HYgX, r.HXgY, r.I];
    got.forEach((g, i) => expect(Math.abs(g - want[i]), `value ${i}`).toBeLessThan(1e-4));
  });
  it("P(y) for the second row is 0.6, 0.4", () => {
    const r = dmc([0.6, 0.4], [[0.8, 0.2], [0.3, 0.7]]);
    expect(r.py[0]).toBeCloseTo(0.6, 10);
    expect(r.py[1]).toBeCloseTo(0.4, 10);
  });
  it("a channel whose rows are equal gives I(X;Y) = 0", () => {
    expect(dmc([0.3, 0.7], [[0.6, 0.4], [0.6, 0.4]]).I).toBeCloseTo(0, 12);
  });
  it("handles zero probabilities without NaN", () => {
    const r = dmc([1, 0], [[1, 0], [0, 1]]);
    expect(Object.values(r).flat(2).every((v) => Number.isFinite(v))).toBe(true);
    expect(r.HX).toBe(0);
  });
});

describe("Expt 3, (7,4) linear block code", () => {
  it("uses the guide's P rows", () => expect(P_ROWS).toEqual(["110", "011", "111", "101"]));
  it("message 1011 gives 1011100", () => expect(str(lbc.encode(bits("1011")))).toBe("1011100"));
  it("minimum distance is 3", () => expect(lbc.minDistance()).toBe(3));
  it("flipping bit 3 gives 1001100, syndrome 111, error at position 3", () => {
    const r = bits("1011100");
    r[2] ^= 1;
    expect(str(r)).toBe("1001100");
    const d = lbc.decode(r);
    expect(str(d.syndrome)).toBe("111");
    expect(d.errorPosition).toBe(3);
    expect(str(d.corrected)).toBe("1011100");
  });
  it("corrects every single-bit error of every codeword", () => {
    for (let m = 0; m < 16; m++) {
      const msg = [3, 2, 1, 0].map((k) => (m >> k) & 1);
      const c = lbc.encode(msg);
      for (let i = 0; i < 7; i++) {
        const r = [...c];
        r[i] ^= 1;
        expect(str(lbc.decode(r).corrected)).toBe(str(c));
      }
    }
  });
  it("two errors are miscorrected", () => {
    const r = bits("1011100");
    r[0] ^= 1;
    r[1] ^= 1;
    const d = lbc.decode(r);
    expect(str(d.corrected)).not.toBe("1011100");
  });
  it("G times H transpose is zero", () => {
    for (const g of lbc.G) for (const h of lbc.H) expect(g.reduce((s, v, i) => s ^ (v & h[i]), 0)).toBe(0);
  });
});

describe("Expt 4, cyclic encoder with shift registers", () => {
  it("message 1101 gives states 110, 101, 100, 100 and codeword 1101001", () => {
    const r = cyclicEncodeSteps(bits("1101"));
    expect(r.steps.map((s) => str(s.state))).toEqual(["110", "101", "100", "100"]);
    expect(str(r.parity)).toBe("001");
    expect(str(r.codeword)).toBe("1101001");
  });
  it("message 1011 gives parity 000", () => {
    expect(str(cyclicEncodeSteps(bits("1011")).parity)).toBe("000");
  });
  it("every codeword is divisible by g(x)", () => {
    for (let m = 0; m < 16; m++) {
      const c = cyclicEncodeSteps([3, 2, 1, 0].map((k) => (m >> k) & 1)).codeword;
      // long division, highest power first
      const rem = [...c];
      for (let i = 0; i <= rem.length - 4; i++) if (rem[i]) [1, 0, 1, 1].forEach((g, j) => (rem[i + j] ^= g));
      expect(rem.slice(-3)).toEqual([0, 0, 0]);
    }
  });
});

describe("Expt 5, Viterbi decoding", () => {
  it("message 1011 plus tail gives 11 10 00 01 01 11", () => {
    expect(str(convEncode(bits("1011")))).toBe("111000010111");
  });
  it("received 11 00 00 00 01 11 decodes to 1011 with path metric 2", () => {
    const r = viterbi(bits("11 00 00 00 01 11"), 4);
    expect(str(r.decoded)).toBe("1011");
    expect(r.pathMetric).toBe(2);
  });
  it("decodes every error-free message", () => {
    for (let m = 0; m < 16; m++) {
      const msg = [3, 2, 1, 0].map((k) => (m >> k) & 1);
      const r = viterbi(convEncode(msg), 4);
      expect(r.decoded).toEqual(msg);
      expect(r.pathMetric).toBe(0);
    }
  });
  it("keeps one survivor per state per step, ending in state 00", () => {
    const r = viterbi(bits("11 00 00 00 01 11"), 4);
    expect(r.steps).toHaveLength(6);
    expect(r.steps.every((s) => s.metrics.length === 4)).toBe(true);
    expect(r.survivorStates.at(-1)).toBe(0);
  });
});

describe("GF(16) with x^4 + x + 1", () => {
  it("alpha^15 = 1 and every non-zero element has an inverse", () => {
    expect(gf.exp[15]).toBe(1);
    for (let a = 1; a < 16; a++) expect(gf.mul(a, gf.inv(a))).toBe(1);
  });
});

describe("Expt 6, BCH (15,7)", () => {
  it("uses g(x) = x^8 + x^7 + x^6 + x^4 + 1", () => expect(str(BCH_G)).toBe("111010001"));
  it("message 1011001 gives 101100100011110", () => expect(str(bchEncode(bits("1011001")))).toBe("101100100011110"));
  it("minimum distance is 5", () => {
    let min = 15;
    for (let m = 1; m < 128; m++) {
      const w = bchEncode([6, 5, 4, 3, 2, 1, 0].map((k) => (m >> k) & 1)).reduce((a, b) => a + b, 0);
      min = Math.min(min, w);
    }
    expect(min).toBe(5);
  });
  it("corrects all 15 single and 105 double error patterns (120 in all)", () => {
    const c = bchEncode(bits("1011001"));
    let n = 0;
    for (let i = 0; i < 15; i++) {
      for (let j = i; j < 15; j++) {
        const r = [...c];
        r[i] ^= 1;
        if (j !== i) r[j] ^= 1;
        const d = bchDecode(r);
        expect(d.status, `errors at ${i},${j}`).toBe("corrected");
        expect(str(d.codeword)).toBe(str(c));
        n++;
      }
    }
    expect(n).toBe(120);
  });
  it("with 3 errors the decoder fails or returns a wrong codeword", () => {
    const c = bchEncode(bits("1011001"));
    let failed = 0;
    let wrong = 0;
    for (let i = 0; i < 15; i++)
      for (let j = i + 1; j < 15; j++)
        for (let k = j + 1; k < 15; k++) {
          const r = [...c];
          r[i] ^= 1;
          r[j] ^= 1;
          r[k] ^= 1;
          const d = bchDecode(r);
          if (d.status === "failed") failed++;
          else {
            expect(str(d.codeword)).not.toBe(str(c));
            wrong++;
          }
        }
    expect(failed + wrong).toBe(455);
    expect(wrong).toBeGreaterThan(0); // so the page must not claim 3 errors are always detected
  });
});

describe("Expt 6, RS (15,11) over GF(16)", () => {
  const rand = mulberry32(42);
  const sym = () => Math.floor(rand() * 16);
  it("round trip with 0, 1 and 2 symbol errors", () => {
    for (let t = 0; t < 300; t++) {
      const msg = Array.from({ length: 11 }, sym);
      const c = rsEncode(msg);
      expect(c.slice(0, 11)).toEqual(msg);
      const nErr = t % 3;
      const r = [...c];
      const pos = new Set<number>();
      while (pos.size < nErr) pos.add(Math.floor(rand() * 15));
      for (const p of pos) r[p] ^= 1 + Math.floor(rand() * 15);
      const d = rsDecode(r);
      expect(d.status).toBe(nErr ? "corrected" : "no-errors");
      expect(d.codeword).toEqual(c);
    }
  });
  it("a burst of 4 bits inside one symbol is one symbol error", () => {
    const c = rsEncode([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const r = [...c];
    r[5] ^= 0b1111;
    const d = rsDecode(r);
    expect(d.status).toBe("corrected");
    expect(d.errorPositions).toEqual([5]);
    expect(d.codeword).toEqual(c);
  });
});

describe("Expt 7, text file chain", () => {
  it("with no channel errors the text is identical", () => {
    const text = "Information theory and coding lab, PICT 2026-27. ✓ unicode too";
    const r = runChain(text, { errorRate: 0, seed: 1, channelCoding: true });
    expect(r.recovered).toBe(text);
    expect(r.uncoded.recovered).toBe(text);
    expect(r.bitErrorsAdded).toBe(0);
  });
  it("the same seed gives the same result", () => {
    const a = runChain("hello world hello world", { errorRate: 0.02, seed: 7, channelCoding: true });
    const b = runChain("hello world hello world", { errorRate: 0.02, seed: 7, channelCoding: true });
    expect(a).toEqual(b);
  });
  it("reports sizes at each stage", () => {
    const r = runChain("aaaabbc", { errorRate: 0, seed: 1, channelCoding: true });
    expect(r.sizes.textBits).toBe(7 * 8);
    expect(r.sizes.huffmanBits).toBe(4 * 1 + 2 * 2 + 1 * 2);
    expect(r.sizes.channelBits).toBe(Math.ceil(10 / 4) * 7);
  });
  it("Hamming corrects single errors per block that the uncoded path cannot", () => {
    const text = "the quick brown fox jumps over the lazy dog";
    const r = runChain(text, { errorRate: 0.01, seed: 3, channelCoding: true });
    expect(r.bitErrorsAdded).toBeGreaterThan(0);
    expect(r.blocksCorrected).toBeGreaterThan(0);
  });
  it("a single text character works", () => {
    expect(runChain("a", { errorRate: 0, seed: 1, channelCoding: true }).recovered).toBe("a");
  });
});
