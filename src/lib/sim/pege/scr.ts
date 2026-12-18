// Illustrative SCR model, not a datasheet (guide 8.2). Parameters are shown on screen.

export const SCR_DEFAULTS = {
  vbo0: 40, // forward break-over voltage with no gate current, V
  igt: 20, // gate current that makes the SCR behave like a diode, mA
  ih: 0.02, // holding current, A
  il: 0.05, // latching current, A
  vOn: 1.1, // on-state voltage at the holding current, V
  rOn: 0.2, // on-state slope resistance, Ω
  rOff: 400_000, // forward blocking leakage resistance, Ω
};

/** Break-over voltage falls with gate current; at IGT the SCR turns on like a diode. */
export function vbo(igMa: number, p = SCR_DEFAULTS) {
  const x = Math.min(1, Math.max(0, igMa / p.igt));
  return Math.max(p.vOn + 0.5, p.vbo0 * (1 - x * x));
}

export type ScrState = { on: boolean };
export type ScrInput = { vak: number; ia: number; ig: number; gateRemoved?: boolean };

/** One step of the on/off logic: fire at VBO (or by gate), stay on above IH, latch only above IL. */
export function scrState(s: ScrState, x: ScrInput, p = SCR_DEFAULTS): ScrState {
  if (s.on) return { on: x.ia >= p.ih };
  const fires = x.vak >= vbo(x.ig, p);
  if (!fires) return { on: false };
  if (x.gateRemoved && x.ia < p.il) return { on: false };
  return { on: x.ia >= p.ih };
}

/** Forward V-I curve for a gate current: blocking branch up to VBO, then the on-state branch. */
export function scrCurve(igMa: number, p = SCR_DEFAULTS) {
  const pts: { v: number; i: number; region: "blocking" | "on" }[] = [];
  const top = vbo(igMa, p);
  for (let k = 0; k <= 40; k++) {
    const v = (top * k) / 40;
    pts.push({ v, i: v / p.rOff, region: "blocking" });
  }
  for (let k = 0; k <= 30; k++) {
    const i = p.ih + (k / 30) * 0.5;
    pts.push({ v: p.vOn + (i - p.ih) * p.rOn, i, region: "on" });
  }
  return pts;
}
