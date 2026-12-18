// Single-phase full-bridge inverter with sinusoidal PWM, bipolar switching: the output is
// +Vdc when the sine reference is above the triangular carrier and −Vdc otherwise.

export function spwm({ vdc, m, mf, n = 20000 }: { vdc: number; m: number; mf: number; n?: number }) {
  const t: number[] = [];
  const ref: number[] = [];
  const carrier: number[] = [];
  const out: number[] = [];
  let a1 = 0;
  let b1 = 0;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n; // fraction of one output cycle
    const r = m * Math.sin(2 * Math.PI * x);
    const ph = (x * mf) % 1; // carrier phase: triangle between −1 and 1
    const c = ph < 0.5 ? -1 + 4 * ph : 3 - 4 * ph;
    const o = r >= c ? vdc : -vdc;
    t.push(x);
    ref.push(r);
    carrier.push(c);
    out.push(o);
    a1 += o * Math.cos(2 * Math.PI * x);
    b1 += o * Math.sin(2 * Math.PI * x);
  }
  const fundamental = (2 / n) * Math.hypot(a1, b1); // peak of the fundamental
  return { t, ref, carrier, out, fundamental };
}
