import { describe, expect, it } from "vitest";
import { bench, initialBench, LINKS, type BenchState } from "@/lib/sim/pege/bench";
import { benchView, cableStates, croTrace, hasWebGL } from "@/lib/sim/pege/bench-view";
import { average } from "@/lib/sim/pege/converters";

const wired = (): BenchState => LINKS.reduce((s, l) => bench(s, { type: "connect", link: l.id }), initialBench);
const on = () => bench(wired(), { type: "power", on: true });

describe("3D bench helpers (guide 8.2)", () => {
  it("shows a flat CRO trace until the probe is connected and the supply is on", () => {
    expect(croTrace(initialBench, 100).every((v) => v === 0)).toBe(true);
    expect(croTrace(wired(), 100).every((v) => v === 0)).toBe(true);
  });
  it("shows the full converter R-load output once powered, matching the readings", () => {
    const t = croTrace(on(), 3600);
    expect(Math.max(...t)).toBeCloseTo(24 * Math.SQRT2, 1);
    expect(average(t)).toBeCloseTo(10.8, 1);
    expect(Math.min(...t)).toBe(0);
  });
  it("follows the firing angle", () => {
    const s = bench(on(), { type: "alpha", deg: 0 });
    expect(average(croTrace(s, 3600))).toBeCloseTo(21.61, 1);
  });
  it("marks each cable connected, next or waiting", () => {
    expect(cableStates(initialBench)).toEqual({ "supply-bridge": "next", "bridge-load": "waiting", "cro-load": "waiting", "gate-trigger": "waiting" });
    const s = bench(initialBench, { type: "connect", link: "supply-bridge" });
    expect(cableStates(s)["supply-bridge"]).toBe("connected");
    expect(cableStates(s)["bridge-load"]).toBe("next");
    expect(Object.values(cableStates(wired()))).toEqual(["connected", "connected", "connected", "connected"]);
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
