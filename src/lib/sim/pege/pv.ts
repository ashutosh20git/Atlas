// Single-diode PV model (guide 8.2): I = Iph − I0 (exp((V + I Rs)/(n Ns Vt)) − 1) − (V + I Rs)/Rsh.
// Assumed parameters for a 36-cell module; they are listed on the page. Not a datasheet.

export const PV_DEFAULTS = {
  ns: 36, // cells in series
  iscRef: 5, // short-circuit current at 1000 W/m², 25 °C, A
  vocRef: 21.6, // open-circuit voltage at 1000 W/m², 25 °C, V
  ki: 0.0025, // Isc temperature coefficient, A/°C
  kv: -0.08, // Voc temperature coefficient, V/°C
  n: 1.3, // diode ideality factor
  rs: 0.2, // series resistance, Ω
  rsh: 300, // shunt resistance, Ω
};

const K = 1.380649e-23;
const Q = 1.602176634e-19;

function params(g: number, tC: number, p = PV_DEFAULTS) {
  const tK = tC + 273.15;
  const a = (p.n * p.ns * K * tK) / Q; // modified ideality: n Ns Vt
  const isc = (p.iscRef + p.ki * (tC - 25)) * (g / 1000);
  const voc = p.vocRef + p.kv * (tC - 25);
  // Choose I0 so that I = 0 at V = Voc (at 1000 W/m² for this temperature), then scale Iph with G.
  const iscFull = p.iscRef + p.ki * (tC - 25);
  const i0 = (iscFull - voc / p.rsh) / (Math.exp(voc / a) - 1);
  const iph = isc * (1 + p.rs / p.rsh);
  return { a, i0, iph };
}

/** Current at terminal voltage V, by Newton's method on the implicit equation. */
export function pvCurrent(v: number, g: number, tC: number, p = PV_DEFAULTS) {
  const { a, i0, iph } = params(g, tC, p);
  let i = iph;
  for (let k = 0; k < 60; k++) {
    const e = Math.exp((v + i * p.rs) / a);
    const f = iph - i0 * (e - 1) - (v + i * p.rs) / p.rsh - i;
    const df = -i0 * e * (p.rs / a) - p.rs / p.rsh - 1;
    const step = f / df;
    i -= step;
    if (Math.abs(step) < 1e-10) break;
  }
  return i;
}

export function pvCurve(g: number, tC: number, p = PV_DEFAULTS, steps = 400) {
  const pts: { v: number; i: number; p: number }[] = [];
  const vmax = (p.vocRef + p.kv * (tC - 25)) * 1.05;
  for (let k = 0; k <= steps; k++) {
    const v = (vmax * k) / steps;
    const i = pvCurrent(v, g, tC, p);
    if (i < 0) break;
    pts.push({ v, i, p: v * i });
  }
  const mpp = pts.reduce((b, x) => (x.p > b.p ? x : b), pts[0]);
  // Open-circuit voltage by bisection on I(V) = 0.
  let lo = 0;
  let hi = vmax * 1.2;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (pvCurrent(mid, g, tC, p) > 0) lo = mid;
    else hi = mid;
  }
  return { pts, mpp, isc: pvCurrent(0, g, tC, p), voc: (lo + hi) / 2 };
}
