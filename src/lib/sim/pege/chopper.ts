// Ideal step-down (type A) chopper with an R load (guide 8.2): Vdc = D Vs, Vrms = √D Vs.

export function chopper(vs: number, d: number) {
  if (!(d >= 0 && d <= 1)) throw new RangeError("Duty cycle must be between 0 and 1");
  return { vdc: d * vs, vrms: Math.sqrt(d) * vs };
}

/** Output over `periods` switching periods, 1000 samples each. */
export function chopperWave(vs: number, d: number, periods = 3, perPeriod = 1000) {
  chopper(vs, d);
  const t: number[] = [];
  const v: number[] = [];
  for (let i = 0; i < periods * perPeriod; i++) {
    const phase = ((i + 0.5) % perPeriod) / perPeriod;
    t.push((i + 0.5) / perPeriod);
    v.push(phase < d ? vs : 0);
  }
  return { t, v };
}
