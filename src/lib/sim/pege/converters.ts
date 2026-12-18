// Ideal single-phase phase-controlled circuits (guide 8.2). Ideal switches, no source
// inductance. "RL" means a highly inductive load with continuous, ripple-free current.

const rad = (deg: number) => (deg * Math.PI) / 180;
export const vmOf = (vs: number) => Math.SQRT2 * vs;

/** Semi-converter (any load) and full converter with an R load. */
export const semiVdcR = (vs: number, alphaDeg: number) => (vmOf(vs) / Math.PI) * (1 + Math.cos(rad(alphaDeg)));

/** RMS of the R-load output: Vs √((π − α + ½ sin 2α)/π). Also the AC regulator's RMS. */
export function rmsR(vs: number, alphaDeg: number) {
  const a = rad(alphaDeg);
  return vs * Math.sqrt(Math.max(0, (Math.PI - a + 0.5 * Math.sin(2 * a)) / Math.PI));
}

/** Full converter, continuous current: (2Vm/π) cos α. Negative beyond 90° (inverting). */
export const fullVdcRLContinuous = (vs: number, alphaDeg: number) => ((2 * vmOf(vs)) / Math.PI) * Math.cos(rad(alphaDeg));

export type CircuitType = "semi" | "full" | "ac";
export type Load = "R" | "RL";

/** Output voltage over one supply cycle, N samples at θ = (i + ½)·2π/N. */
export function converterWave({ type, load, vs, alphaDeg, n = 3600 }: { type: CircuitType; load: Load; vs: number; alphaDeg: number; n?: number }) {
  const vm = vmOf(vs);
  const a = rad(Math.min(180, Math.max(0, alphaDeg)));
  const theta: number[] = [];
  const v: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) * 2 * Math.PI) / n;
    const inHalf = t % Math.PI; // angle since the last zero crossing
    const s = Math.sin(t);
    let out: number;
    if (type === "ac") out = inHalf >= a ? vm * s : 0;
    else if (type === "full" && load === "RL") {
      // The incoming pair conducts from α to α + π: the load sees ±Vm sin θ including the negative part.
      out = inHalf >= a ? vm * Math.abs(s) : -vm * Math.abs(s);
      if (a === 0) out = vm * Math.abs(s);
    } else out = inHalf >= a ? vm * Math.abs(s) : 0; // R load, or semi-converter freewheeling
    theta.push(t);
    v.push(out);
  }
  return { theta, v };
}

export const average = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
export const rms = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);
export const round2 = (x: number) => Math.round(x * 100) / 100 + 0; // + 0 turns -0 into 0
