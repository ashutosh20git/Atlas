// Expt 6: BCH (15,7) and RS (15,11) over GF(16). Arrays are written highest power first,
// the way they appear on the page, so array index i is the coefficient of x^(14 − i).
import { gf } from "./gf16";

const N = 15;

/** g(x) = x⁸ + x⁷ + x⁶ + x⁴ + 1 = m1(x)·m3(x), so α, α², α³, α⁴ are roots. */
export const BCH_G = [1, 1, 1, 0, 1, 0, 0, 0, 1];

/** Binary long division, highest power first. Returns the remainder (deg g bits). */
function binRemainder(dividend: readonly number[], g: readonly number[]): number[] {
  const r = [...dividend];
  for (let i = 0; i <= r.length - g.length; i++) if (r[i]) g.forEach((b, j) => (r[i + j] ^= b));
  return r.slice(r.length - (g.length - 1));
}

export function bchEncode(msg: readonly number[]): number[] {
  if (msg.length !== 7) throw new RangeError("BCH (15,7) needs 7 message bits.");
  return [...msg, ...binRemainder([...msg, ...new Array(8).fill(0)], BCH_G)];
}

/** Syndromes S1..S4: the received polynomial evaluated at α¹..α⁴. */
export function syndromes(r: readonly number[]): number[] {
  const low = [...r].reverse(); // lowest power first
  return [1, 2, 3, 4].map((j) => gf.evalPoly(low, gf.exp[j]));
}

/** Berlekamp-Massey: the shortest error locator Λ(x), lowest power first. */
export function berlekampMassey(S: readonly number[]): number[] {
  let C = [1];
  let B = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let n = 0; n < S.length; n++) {
    let d = S[n];
    for (let i = 1; i <= L; i++) d ^= gf.mul(C[i] ?? 0, S[n - i]);
    if (d === 0) {
      m++;
      continue;
    }
    const coef = gf.div(d, b);
    const T = [...C];
    const next = [...C];
    B.forEach((v, i) => {
      next[i + m] = (next[i + m] ?? 0) ^ gf.mul(coef, v);
    });
    C = next.map((v) => v ?? 0);
    if (2 * L <= n) {
      L = n + 1 - L;
      B = T;
      b = d;
      m = 1;
    } else m++;
  }
  while (C.length > 1 && C[C.length - 1] === 0) C.pop();
  return C;
}

/** Chien search: the powers p where Λ(α^−p) = 0, i.e. errors at x^p. */
function chien(lambda: readonly number[]): number[] {
  const powers: number[] = [];
  for (let p = 0; p < N; p++) if (gf.evalPoly(lambda, gf.pow(gf.exp[1], -p)) === 0) powers.push(p);
  return powers;
}

export type DecodeStatus = "no-errors" | "corrected" | "failed";

export type BchDecode = {
  status: DecodeStatus;
  syndromes: number[];
  lambda: number[];
  /** Array indices (0 = leftmost bit) the decoder flipped. */
  errorPositions: number[];
  codeword: number[];
  message: number[];
};

export function bchDecode(r: readonly number[]): BchDecode {
  const S = syndromes(r);
  if (S.every((s) => s === 0)) return { status: "no-errors", syndromes: S, lambda: [1], errorPositions: [], codeword: [...r], message: r.slice(0, 7) };
  const lambda = berlekampMassey(S);
  const deg = lambda.length - 1;
  const powers = chien(lambda);
  const fail = { status: "failed" as const, syndromes: S, lambda, errorPositions: [], codeword: [...r], message: r.slice(0, 7) };
  if (deg > 2 || powers.length !== deg) return fail;
  const c = [...r];
  const errorPositions = powers.map((p) => N - 1 - p).sort((a, b) => a - b);
  for (const i of errorPositions) c[i] ^= 1;
  if (syndromes(c).some(Boolean)) return fail;
  return { status: "corrected", syndromes: S, lambda, errorPositions, codeword: c, message: c.slice(0, 7) };
}

// ---- Reed-Solomon (15,11), t = 2, roots α¹..α⁴ ----

/** g(x) = (x − α)(x − α²)(x − α³)(x − α⁴), highest power first. */
export const RS_G = (() => {
  let g = [1]; // highest first
  for (let i = 1; i <= 4; i++) {
    const root = gf.exp[i];
    const next = new Array(g.length + 1).fill(0);
    g.forEach((c, k) => {
      next[k] ^= c;
      next[k + 1] ^= gf.mul(c, root);
    });
    g = next;
  }
  return g;
})();

export function rsEncode(msg: readonly number[]): number[] {
  if (msg.length !== 11) throw new RangeError("RS (15,11) needs 11 symbols.");
  const r = [...msg, 0, 0, 0, 0];
  for (let i = 0; i < 11; i++) {
    const c = r[i];
    if (c) RS_G.forEach((g, j) => (r[i + j] ^= gf.mul(g, c)));
  }
  return [...msg, ...r.slice(11)];
}

export type RsDecode = BchDecode & { errorValues: number[] };

export function rsDecode(r: readonly number[]): RsDecode {
  const S = syndromes(r);
  if (S.every((s) => s === 0)) return { status: "no-errors", syndromes: S, lambda: [1], errorPositions: [], errorValues: [], codeword: [...r], message: r.slice(0, 11) };
  const lambda = berlekampMassey(S);
  const deg = lambda.length - 1;
  const powers = chien(lambda);
  const fail = { status: "failed" as const, syndromes: S, lambda, errorPositions: [], errorValues: [], codeword: [...r], message: r.slice(0, 11) };
  if (deg > 2 || powers.length !== deg) return fail;
  // Forney: Ω(x) = S(x)Λ(x) mod x⁴, e = Ω(X⁻¹) / Λ'(X⁻¹) for roots starting at α¹.
  const omega = new Array(4).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j <= i && j < lambda.length; j++) omega[i] ^= gf.mul(S[i - j], lambda[j]);
  const dLambda = lambda.map((c, i) => (i % 2 === 1 ? c : 0)).slice(1); // formal derivative in GF(2^m)
  const c = [...r];
  const found: { index: number; value: number }[] = [];
  for (const p of powers) {
    const xInv = gf.pow(gf.exp[1], -p);
    const den = gf.evalPoly(dLambda, xInv);
    if (!den) return fail;
    const value = gf.div(gf.evalPoly(omega, xInv), den);
    const index = N - 1 - p;
    c[index] ^= value;
    found.push({ index, value });
  }
  if (syndromes(c).some(Boolean)) return fail;
  found.sort((a, b) => a.index - b.index);
  return {
    status: "corrected",
    syndromes: S,
    lambda,
    errorPositions: found.map((f) => f.index),
    errorValues: found.map((f) => f.value),
    codeword: c,
    message: c.slice(0, 11),
  };
}
