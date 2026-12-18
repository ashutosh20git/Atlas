import { describe, expect, it } from "vitest";
import { bench, initialBench, type BenchState } from "@/lib/sim/pege/bench";
import { BENCHES } from "@/lib/sim/pege/benches";
import { benchSummary, benchView, cableStates, hasWebGL, scopeTrace } from "@/lib/sim/pege/bench-view";
import { average } from "@/lib/sim/pege/converters";

const b = BENCHES["pege/full-converter"];
const wired = (): BenchState => b.links.reduce((s, l) => bench(b, s, { type: "connect", link: l.id }), initialBench(b));
const on = () => bench(b, wired(), { type: "power", on: true });

describe("3D bench helpers (guide 8.2)", () => {
  it("shows a flat CRO trace until the probe is connected and the supply is on", () => {
    expect(scopeTrace(b, initialBench(b), 100).every((v) => v === 0)).toBe(true);
    expect(scopeTrace(b, wired(), 100).every((v) => v === 0)).toBe(true);
  });
  it("shows the full converter R-load output once powered, matching the readings", () => {
    const t = scopeTrace(b, on(), 3600);
    expect(Math.max(...t)).toBeCloseTo(24 * Math.SQRT2, 1);
    expect(average(t)).toBeCloseTo(10.8, 1);
    expect(Math.min(...t)).toBe(0);
  });
  it("follows the firing angle", () => {
    const s = bench(b, on(), { type: "set", control: "alpha", value: 0 });
    expect(average(scopeTrace(b, s, 3600))).toBeCloseTo(21.61, 1);
  });
  it("marks each cable connected, next or waiting", () => {
    expect(cableStates(b, initialBench(b))).toEqual({ "supply-bridge": "next", "bridge-load": "waiting", "cro-load": "waiting", "gate-trigger": "waiting" });
    const s = bench(b, initialBench(b), { type: "connect", link: "supply-bridge" });
    expect(cableStates(b, s)["supply-bridge"]).toBe("connected");
    expect(cableStates(b, s)["bridge-load"]).toBe("next");
    expect(Object.values(cableStates(b, wired()))).toEqual(["connected", "connected", "connected", "connected"]);
  });
  it("describes the bench in words", () => {
    expect(benchSummary(b, initialBench(b))).toBe("Connected: 0 of 4. Supply off. The CRO shows a flat line.");
    expect(benchSummary(b, on())).toBe("Connected: 4 of 4. Supply on. The CRO shows the load voltage for α = 90°.");
    const pv = BENCHES["pege/pv-array"];
    expect(benchSummary(pv, initialBench(pv))).toBe("Connected: 0 of 5. Lamp off. Ammeter: no reading. Voltmeter: no reading.");
  });
  it("uses 3D when WebGL works, unless the student picks the 2D drawing", () => {
    expect(benchView({ webgl: true, choice: null })).toBe("3d");
    expect(benchView({ webgl: true, choice: "2d" })).toBe("2d");
    expect(benchView({ webgl: false, choice: null })).toBe("2d");
    expect(benchView({ webgl: false, choice: "3d" })).toBe("2d");
  });
  it("detects WebGL without throwing", () => {
    const canvas = (ctx: unknown) => () => ({ getContext: () => ctx }) as unknown as HTMLCanvasElement;
    expect(hasWebGL(canvas({}))).toBe(true);
    expect(hasWebGL(canvas(null))).toBe(false);
    expect(
      hasWebGL(() => {
        throw new Error("no canvas");
      }),
    ).toBe(false);
  });
});
