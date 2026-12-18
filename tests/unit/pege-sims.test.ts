import { describe, expect, it } from "vitest";
import { average, converterWave, fullVdcRLContinuous, rms, rmsR, semiVdcR, vmOf } from "@/lib/sim/pege/converters";
import { chopper, chopperWave } from "@/lib/sim/pege/chopper";
import { spwm } from "@/lib/sim/pege/pwm";
import { scrCurve, SCR_DEFAULTS, scrState, vbo } from "@/lib/sim/pege/scr";
import { MOSFET_DEFAULTS, mosfetId, estimateVt } from "@/lib/sim/pege/mosfet";
import { PV_DEFAULTS, pvCurve, pvCurrent } from "@/lib/sim/pege/pv";
import { bench, initialBench, type BenchAction, type BenchState } from "@/lib/sim/pege/bench";
import { BENCHES } from "@/lib/sim/pege/benches";

const VS = 24;

describe("Expts 3 and 4: converter table (guide 8.2, R load, 24 V RMS)", () => {
  const table: [number, number, number][] = [
    [0, 21.61, 24.0],
    [30, 20.16, 23.65],
    [60, 16.21, 21.53],
    [90, 10.8, 16.97],
    [120, 5.4, 10.61],
    [180, 0, 0],
  ];
  it.each(table)("α = %i°: Vdc %f V, Vrms %f V", (a, vdc, vr) => {
    expect(semiVdcR(VS, a)).toBeCloseTo(vdc, 2);
    expect(rmsR(VS, a)).toBeCloseTo(vr, 2);
  });
  it.each(table)("the drawn waveform at α = %i° has the same average and RMS", (a, vdc, vr) => {
    for (const type of ["semi", "full"] as const) {
      const w = converterWave({ type, load: "R", vs: VS, alphaDeg: a });
      expect(average(w.v)).toBeCloseTo(vdc, 1);
      expect(rms(w.v)).toBeCloseTo(vr, 1);
    }
  });
  it("Vm = √2 Vs", () => expect(vmOf(24)).toBeCloseTo(33.941, 3));
  it("semi and full converters give the same waveform for an R load", () => {
    const a = converterWave({ type: "semi", load: "R", vs: VS, alphaDeg: 60 }).v;
    const b = converterWave({ type: "full", load: "R", vs: VS, alphaDeg: 60 }).v;
    expect(a).toEqual(b);
  });
  it("with a highly inductive load the full converter gives (2Vm/π) cos α and goes negative past 90°", () => {
    expect(fullVdcRLContinuous(VS, 60)).toBeCloseTo((2 * vmOf(VS) * 0.5) / Math.PI, 6);
    expect(average(converterWave({ type: "full", load: "RL", vs: VS, alphaDeg: 60 }).v)).toBeCloseTo(10.8, 1);
    expect(average(converterWave({ type: "full", load: "RL", vs: VS, alphaDeg: 120 }).v)).toBeCloseTo(-10.8, 1);
    expect(fullVdcRLContinuous(VS, 120)).toBeLessThan(0);
    expect(rms(converterWave({ type: "full", load: "RL", vs: VS, alphaDeg: 120 }).v)).toBeCloseTo(VS, 1);
  });
  it("with a highly inductive load the semi-converter keeps (Vm/π)(1 + cos α), never negative", () => {
    for (const a of [30, 90, 150]) {
      const w = converterWave({ type: "semi", load: "RL", vs: VS, alphaDeg: a });
      expect(average(w.v)).toBeCloseTo(semiVdcR(VS, a), 1);
      expect(Math.min(...w.v)).toBeGreaterThanOrEqual(0);
      expect(rms(w.v)).toBeCloseTo(rmsR(VS, a), 1);
    }
  });
});

describe("Expt 7: AC voltage regulator, R load", () => {
  it("same RMS as the converter table, average zero", () => {
    for (const [a, vr] of [[0, 24], [60, 21.53], [90, 16.97], [120, 10.61]] as const) {
      const w = converterWave({ type: "ac", load: "R", vs: VS, alphaDeg: a });
      expect(rms(w.v)).toBeCloseTo(vr, 1);
      expect(Math.abs(average(w.v))).toBeLessThan(0.05);
    }
  });
});

describe("Expt 6: step-down chopper, R load", () => {
  it("Vdc = D Vs and Vrms = √D Vs", () => {
    expect(chopper(24, 0.25)).toEqual({ vdc: 6, vrms: 12 });
    expect(chopper(24, 1)).toEqual({ vdc: 24, vrms: 24 });
    expect(chopper(12, 0.5).vrms).toBeCloseTo(8.485, 3);
  });
  it("the drawn waveform agrees", () => {
    const w = chopperWave(24, 0.3, 3);
    expect(average(w.v)).toBeCloseTo(7.2, 1);
    expect(rms(w.v)).toBeCloseTo(24 * Math.sqrt(0.3), 1);
  });
  it("rejects duty cycles outside 0 to 1", () => {
    expect(() => chopper(24, 1.2)).toThrow();
  });
});

describe("Expt 5: sinusoidal PWM, bipolar switching", () => {
  it("the fundamental is m × Vdc in the linear range", () => {
    for (const m of [0.4, 0.8, 1]) {
      const r = spwm({ vdc: 24, m, mf: 21 });
      expect(r.fundamental / (m * 24)).toBeCloseTo(1, 1);
    }
  });
  it("the output only takes +Vdc and −Vdc", () => {
    const r = spwm({ vdc: 24, m: 0.8, mf: 9 });
    expect(new Set(r.out)).toEqual(new Set([24, -24]));
  });
  it("over-modulation (m > 1) no longer grows linearly", () => {
    const r = spwm({ vdc: 24, m: 2, mf: 21 });
    expect(r.fundamental).toBeLessThan(2 * 24 * 0.9);
    expect(r.fundamental).toBeLessThanOrEqual((4 / Math.PI) * 24 + 0.2);
  });
});

describe("Expt 1: SCR, illustrative model", () => {
  it("break-over voltage falls as gate current rises", () => {
    const v = [0, 5, 10, 15].map((ig) => vbo(ig));
    expect(v[0]).toBe(SCR_DEFAULTS.vbo0);
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeLessThan(v[i - 1]);
  });
  it("the latching current is above the holding current", () => expect(SCR_DEFAULTS.il).toBeGreaterThan(SCR_DEFAULTS.ih));
  it("turns on at break-over and stays on until the current falls below IH", () => {
    let s = scrState({ on: false }, { vak: 10, ia: 0.001, ig: 0 });
    expect(s.on).toBe(false);
    s = scrState(s, { vak: SCR_DEFAULTS.vbo0 + 1, ia: 0.1, ig: 0 });
    expect(s.on).toBe(true);
    s = scrState(s, { vak: 1, ia: SCR_DEFAULTS.ih * 1.2, ig: 0 });
    expect(s.on).toBe(true);
    s = scrState(s, { vak: 1, ia: SCR_DEFAULTS.ih * 0.8, ig: 0 });
    expect(s.on).toBe(false);
  });
  it("a gate pulse that leaves the current below IL does not latch", () => {
    const s = scrState({ on: false }, { vak: 20, ia: SCR_DEFAULTS.il * 0.5, ig: 20, gateRemoved: true });
    expect(s.on).toBe(false);
  });
  it("the forward curve is blocking, then a drop to the on-state", () => {
    const c = scrCurve(0);
    const onPoints = c.filter((p) => p.region === "on");
    expect(onPoints.every((p) => p.v < 2)).toBe(true);
    expect(c.some((p) => p.region === "blocking" && p.v > SCR_DEFAULTS.vbo0 * 0.9)).toBe(true);
  });
});

describe("Expt 2: MOSFET, illustrative square-law model", () => {
  const { vt, k } = MOSFET_DEFAULTS;
  it("no current below VT", () => expect(mosfetId(vt - 0.5, 10)).toBe(0));
  it("triode and saturation meet at Vds = Vgs − VT", () => {
    const vgs = vt + 2;
    expect(mosfetId(vgs, 2 - 1e-9)).toBeCloseTo(mosfetId(vgs, 2 + 1e-9), 6);
    expect(mosfetId(vgs, 10)).toBeCloseTo((k / 2) * 4, 9);
  });
  it("VT can be found from the √Id line of the transfer curve", () => {
    const pts = [4, 5, 6, 7].map((vgs) => ({ vgs, id: mosfetId(vgs, 15) }));
    expect(estimateVt(pts)).toBeCloseTo(vt, 6);
  });
});

describe("Expt 8: PV array, single-diode model", () => {
  const p = PV_DEFAULTS;
  it("short-circuit current is about Isc, open-circuit voltage about Voc, at 1000 W/m² and 25 °C", () => {
    expect(pvCurrent(0, 1000, 25)).toBeCloseTo(p.iscRef, 1);
    expect(Math.abs(pvCurrent(p.vocRef, 1000, 25))).toBeLessThan(0.05);
  });
  it("the maximum power point lies inside the curve", () => {
    const c = pvCurve(1000, 25);
    expect(c.mpp.v).toBeGreaterThan(0.6 * p.vocRef);
    expect(c.mpp.v).toBeLessThan(p.vocRef);
    expect(c.mpp.p).toBeLessThan(p.iscRef * p.vocRef);
    expect(c.mpp.p / (c.isc * c.voc)).toBeGreaterThan(0.6); // fill factor
  });
  it("current scales with irradiance; heat lowers the voltage", () => {
    expect(pvCurve(500, 25).isc / pvCurve(1000, 25).isc).toBeCloseTo(0.5, 2);
    expect(pvCurve(1000, 50).voc).toBeLessThan(pvCurve(1000, 25).voc);
    expect(pvCurve(1000, 50).mpp.p).toBeLessThan(pvCurve(1000, 25).mpp.p);
  });
});

describe("Expt 4: virtual bench rules (guide 8.2)", () => {
  const b = BENCHES["pege/full-converter"];
  const all: BenchAction[] = [
    { type: "connect", link: "supply-bridge" },
    { type: "connect", link: "bridge-load" },
    { type: "connect", link: "cro-load" },
    { type: "connect", link: "gate-trigger" },
  ];
  const run = (acts: BenchAction[]) => acts.reduce((st: BenchState, x) => bench(b, st, x), initialBench(b));
  it("the supply stays off until the wiring is complete", () => {
    const s = run([...all.slice(0, 3), { type: "power", on: true }]);
    expect(s.powered).toBe(false);
    expect(s.message).toMatch(/gate trigger/);
  });
  it("wiring must follow the order", () => {
    const s = run([all[1]]);
    expect(s.connected).toEqual([]);
    expect(s.message).toMatch(/supply to the SCR bridge/i);
  });
  it("powers on when complete; disconnecting anything switches it off", () => {
    let s = run([...all, { type: "power", on: true }]);
    expect(s.powered).toBe(true);
    s = bench(b, s, { type: "disconnect", link: "cro-load" });
    expect(s.powered).toBe(false);
    expect(s.connected).not.toContain("cro-load");
  });
  it("records α, Vdc and Vrms only while powered", () => {
    let s = run([...all, { type: "set", control: "alpha", value: 60 }, { type: "record" }]);
    expect(s.readings).toEqual([]);
    s = bench(b, bench(b, s, { type: "power", on: true }), { type: "record" });
    expect(s.readings).toEqual([{ alpha: 60, vdc: 16.21, vrms: 21.53 }]);
    expect(s.message).toBe("Recorded α = 60°.");
  });
});
