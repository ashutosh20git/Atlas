// Expt 3: (7,4) systematic linear block code. Codeword = message then parity.

export const P_ROWS = ["110", "011", "111", "101"] as const;
const P = P_ROWS.map((r) => r.split("").map(Number));

const G = P.map((row, i) => [...[0, 1, 2, 3].map((j) => (i === j ? 1 : 0)), ...row]);
// H = [Pᵀ | I3]
const H = [0, 1, 2].map((r) => [...P.map((row) => row[r]), ...[0, 1, 2].map((j) => (r === j ? 1 : 0))]);

function encode(msg: readonly number[]): number[] {
  return G[0].map((_, col) => msg.reduce((s, m, i) => s ^ (m & G[i][col]), 0));
}

function syndrome(r: readonly number[]): number[] {
  return H.map((h) => h.reduce((s, v, i) => s ^ (v & r[i]), 0));
}

export type LbcDecode = {
  syndrome: number[];
  /** 1-based bit position the syndrome points to, or null for a zero syndrome. */
  errorPosition: number | null;
  corrected: number[];
  message: number[];
};

function decode(r: readonly number[]): LbcDecode {
  const s = syndrome(r);
  const corrected = [...r];
  let errorPosition: number | null = null;
  if (s.some(Boolean)) {
    const col = H[0].findIndex((_, c) => H.every((h, k) => h[c] === s[k]));
    errorPosition = col + 1;
    corrected[col] ^= 1;
  }
  return { syndrome: s, errorPosition, corrected, message: corrected.slice(0, 4) };
}

function minDistance(): number {
  let min = 7;
  for (let m = 1; m < 16; m++) {
    const w = encode([3, 2, 1, 0].map((k) => (m >> k) & 1)).reduce((a, b) => a + b, 0);
    min = Math.min(min, w);
  }
  return min;
}

export const lbc = { G, H, encode, syndrome, decode, minDistance };
