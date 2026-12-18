import { describe, expect, it } from "vitest";
import { bench, initialBench, readingsCsv, type BenchAction, type BenchSetup, type BenchState } from "@/lib/sim/pege/bench";
import { BENCHES, benchFor } from "@/lib/sim/pege/benches";
import { cableStates, scopeTrace } from "@/lib/sim/pege/bench-view";
import { average, rms } from "@/lib/sim/pege/converters";
import { vbo } from "@/lib/sim/pege/scr";

const wire = (b: BenchSetup) => b.links.reduce((s, l) => bench(b, s, { type: "connect", link: l.id }), initialBench(b));
const on = (b: BenchSetup) => bench(b, wire(b), { type: "power", on: true });
const set = (b: BenchSetup, s: BenchState, control: string, value: number) => bench(b, s, { type: "set", control, value });
const record = (b: BenchSetup, s: BenchState) => bench(b, s, { type: "record" });
const last = (s: BenchState) => s.readings[s.readings.length - 1];

const SLUGS = ["scr-vi", "mosfet-vi", "semi-converter", "full-converter", "pwm-inverter", "dc-chopper", "ac-regulator", "pv-array"];

describe("practice benches: one per PEGE experiment", () => {
  it("has a bench for every PEGE experiment and none for ITCT", () => {
    expect(Object.keys(BENCHES).sort()).toEqual(SLUGS.map((s) => `pege/${s}`).sort());
    expect(benchFor("itct", "huffman")).toBeNull();
    expect(benchFor("pege", "scr-vi")?.key).toBe("pege/scr-vi");
  });

  for (const b of Object.values(BENCHES)) {
    describe(b.key, () => {
      it("is well formed: links join real items, ids are unique, each item is wired", () => {
        const ids = b.items.map((i) => i.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(b.links.map((l) => l.id)).size).toBe(b.links.length);
        for (const l of b.links) {
          expect(ids).toContain(l.from);
          expect(ids).toContain(l.to);
        }
        for (const i of b.items) expect(b.links.some((l) => l.from === i.id || l.to === i.id)).toBe(true);
        for (const s of b.supplies) expect(ids).toContain(s);
        if (b.scope) expect(b.links.map((l) => l.id)).toContain(b.scope.probe);
      });
      it("keeps the supply off until wired in order, and switches it off on any disconnect", () => {
        let s = bench(b, initialBench(b), { type: "power", on: true });
        expect(s.powered).toBe(false);
        expect(s.message).toMatch(/stays off until the wiring is complete/);
        if (b.links.length > 1) {
          s = bench(b, initialBench(b), { type: "connect", link: b.links[1].id });
          expect(s.connected).toEqual([]);
          expect(s.message).toMatch(/^Connect in order/);
        }
        s = on(b);
        expect(s.powered).toBe(true);
        s = bench(b, s, { type: "disconnect", link: b.links[0].id });
        expect(s.powered).toBe(false);
        expect(s.connected).toEqual([]);
      });
      it("records a reading only while powered, with every column, and exports CSV", () => {
        expect(record(b, wire(b)).readings).toEqual([]);
        const s = record(b, on(b));
        expect(Object.keys(last(s)).sort()).toEqual(b.columns.map((c) => c.key).sort());
        for (const v of Object.values(last(s))) expect(Number.isFinite(v)).toBe(true);
        const csv = readingsCsv(b, s.readings).trim().split("\n");
        expect(csv).toHaveLength(2);
        expect(csv[0].split(",")).toHaveLength(b.columns.length);
      });
      it("keeps controls inside their limits", () => {
        for (const c of b.controls) {
          expect(set(b, initialBench(b), c.id, c.max + 1000).values[c.id]).toBe(c.max);
          expect(set(b, initialBench(b), c.id, c.min - 1000).values[c.id]).toBe(c.min);
        }
      });
      it("shows a flat CRO trace until probed and powered", () => {
        if (!b.scope) return;
        expect(scopeTrace(b, wire(b), 50).every((v) => v === 0)).toBe(true);
        expect(scopeTrace(b, on(b), 50).some((v) => v !== 0)).toBe(true);
      });
      it("marks the first cable as next at the start", () => {
        expect(cableStates(b, initialBench(b))[b.links[0].id]).toBe("next");
      });
    });
  }
});

describe("bench readings match the simulator maths (guide 8.2)", () => {
  it("Expt 4 full converter: α 60° gives 16.21 V and 21.53 V; CRO average 10.80 V at 90°", () => {
    const b = BENCHES["pege/full-converter"];
    expect(last(record(b, set(b, on(b), "alpha", 60)))).toEqual({ alpha: 60, vdc: 16.21, vrms: 21.53 });
    expect(average(scopeTrace(b, on(b), 3600))).toBeCloseTo(10.8, 1);
  });
  it("Expt 3 semi-converter, R load: same values as the full converter", () => {
    const b = BENCHES["pege/semi-converter"];
    expect(last(record(b, set(b, on(b), "alpha", 60)))).toEqual({ alpha: 60, vdc: 16.21, vrms: 21.53 });
  });
  it("Expt 7 AC regulator: Vrms 21.53 V at 60°, average zero on the CRO", () => {
    const b = BENCHES["pege/ac-regulator"];
    expect(last(record(b, set(b, on(b), "alpha", 60))).vrms).toBe(21.53);
    expect(average(scopeTrace(b, set(b, on(b), "alpha", 60), 3600))).toBeCloseTo(0, 6);
  });
  it("Expt 6 chopper: D 0.25 gives 6 V and 12 V", () => {
    const b = BENCHES["pege/dc-chopper"];
    expect(last(record(b, set(b, on(b), "duty", 0.25)))).toEqual({ duty: 0.25, vdc: 6, vrms: 12 });
    const t = scopeTrace(b, set(b, on(b), "duty", 0.25), 3000);
    expect(average(t)).toBeCloseTo(6, 1);
    expect(rms(t)).toBeCloseTo(12, 1);
  });
  it("Expt 5 PWM inverter: fundamental close to m × Vdc in the linear range", () => {
    const b = BENCHES["pege/pwm-inverter"];
    const r = last(record(b, set(b, on(b), "m", 0.8)));
    expect(r.m).toBe(0.8);
    expect(r.v1).toBeCloseTo(19.2, 0);
    expect(r.v1rms).toBeCloseTo(r.v1 / Math.SQRT2, 1);
  });
  it("Expt 1 SCR: blocks below VBO, turns on at VBO, stays on above IH, turns off below it", () => {
    const b = BENCHES["pege/scr-vi"];
    let s = set(b, set(b, on(b), "ig", 0), "vaa", 30);
    expect(last(record(b, s)).ia).toBeLessThan(1); // mA, leakage only
    s = set(b, s, "vaa", vbo(0));
    const fired = last(record(b, s));
    expect(fired.ia).toBeGreaterThan(300);
    expect(fired.vak).toBeLessThan(2);
    s = set(b, s, "vaa", 10); // still above the holding current: stays on
    expect(last(record(b, s)).ia).toBeGreaterThan(20);
    s = set(b, s, "vaa", 2); // below IH: turns off
    expect(last(record(b, s)).ia).toBeLessThan(1);
  });
  it("Expt 1 SCR: more gate current lowers the break-over voltage", () => {
    const b = BENCHES["pege/scr-vi"];
    const s = set(b, set(b, on(b), "ig", 15), "vaa", 25);
    expect(last(record(b, s)).ia).toBeGreaterThan(200);
  });
  it("Expt 2 MOSFET: no drain current below VT, square law above it", () => {
    const b = BENCHES["pege/mosfet-vi"];
    let s = set(b, set(b, on(b), "vds", 10), "vgs", 2.5);
    expect(last(record(b, s)).id).toBe(0);
    s = set(b, s, "vgs", 5);
    expect(last(record(b, s)).id).toBe(1000); // mA: 0.5/2 × (5 − 3)² A
  });
  it("Expt 8 PV: short circuit near Isc, open circuit near Voc, power peaks between", () => {
    const b = BENCHES["pege/pv-array"];
    const at = (r: number) => last(record(b, set(b, on(b), "r", r)));
    const lo = at(0.5);
    const hi = at(200);
    const mid = at(4);
    expect(lo.i).toBeGreaterThan(4.5);
    expect(hi.v).toBeGreaterThan(19);
    expect(mid.p).toBeGreaterThan(lo.p);
    expect(mid.p).toBeGreaterThan(hi.p);
    expect(mid.p).toBeCloseTo(mid.v * mid.i, 1);
  });
});

describe("bench actions are typed", () => {
  it("ignores an unknown control", () => {
    const b = BENCHES["pege/full-converter"];
    const a: BenchAction = { type: "set", control: "nope", value: 3 };
    expect(bench(b, initialBench(b), a).values).toEqual(initialBench(b).values);
  });
});
