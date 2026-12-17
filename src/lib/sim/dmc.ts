// Expt 2: entropies of a binary discrete memoryless channel. Pure functions, no React.

/** −Σ p log2 p, with 0 log 0 taken as 0. */
export function entropy(ps: readonly number[]): number {
  return ps.reduce((s, p) => (p > 0 ? s - p * Math.log2(p) : s), 0);
}

export type DmcResult = {
  py: number[];
  joint: number[][];
  HX: number;
  HY: number;
  HXY: number;
  HYgX: number;
  HXgY: number;
  I: number;
};

/** px: source probabilities. ch[i][j] = P(y_j | x_i); each row sums to 1. */
export function dmc(px: readonly number[], ch: readonly (readonly number[])[]): DmcResult {
  const joint = px.map((p, i) => ch[i].map((q) => p * q));
  const py = ch[0].map((_, j) => joint.reduce((s, row) => s + row[j], 0));
  const HX = entropy(px);
  const HY = entropy(py);
  const HXY = entropy(joint.flat());
  const HYgX = HXY - HX;
  const HXgY = HXY - HY;
  const I = Math.max(0, HX + HY - HXY);
  return { py, joint, HX, HY, HXY, HYgX, HXgY, I };
}

/** Keep a probability in [0, 1] and to two decimals, so the other value is exactly 1 − p. */
export function clampP(p: number): number {
  return Math.round(Math.min(1, Math.max(0, p)) * 100) / 100;
}
