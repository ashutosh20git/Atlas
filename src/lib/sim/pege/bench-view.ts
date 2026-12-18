// What the 3D and 2D bench views show, derived from the bench state machine (bench.ts).
// Pure, so both views agree and the rules are unit-tested.
import type { BenchSetup, BenchState } from "./bench";

export type CableState = "connected" | "next" | "waiting";

export function cableStates(b: BenchSetup, s: BenchState): Record<string, CableState> {
  const next = b.links[s.connected.length]?.id;
  return Object.fromEntries(b.links.map((l) => [l.id, s.connected.includes(l.id) ? "connected" : l.id === next ? "next" : "waiting"]));
}

/** CRO trace. Flat until the probe is connected and the supply is on. */
export function scopeTrace(b: BenchSetup, s: BenchState, n = 240): number[] {
  if (!b.scope || !s.powered || !s.connected.includes(b.scope.probe)) return Array.from({ length: n }, () => 0);
  return b.scope.trace(s.values, n);
}

/** Meter displays: a value while powered and the meter is wired, otherwise null. */
export function meterTexts(b: BenchSetup, s: BenchState): Record<string, string | null> {
  const live = s.powered && b.meters ? b.meters(s.values, s.mem) : {};
  return Object.fromEntries(
    b.items
      .filter((i) => i.kind === "meter")
      .map((i) => {
        const wired = b.links.filter((l) => l.from === i.id || l.to === i.id).every((l) => s.connected.includes(l.id));
        return [i.id, wired ? (live[i.id] ?? null) : null];
      }),
  );
}

export function benchSummary(b: BenchSetup, s: BenchState) {
  const parts = [`Connected: ${s.connected.length} of ${b.links.length}.`, `${b.supplyName.charAt(0).toUpperCase()}${b.supplyName.slice(1)} ${s.powered ? "on" : "off"}.`];
  if (b.scope) parts.push(s.powered && s.connected.includes(b.scope.probe) ? `The CRO shows ${b.scope.caption(s.values)}.` : "The CRO shows a flat line.");
  const m = meterTexts(b, s);
  for (const i of b.items) if (i.kind === "meter") parts.push(`${i.label}: ${m[i.id] ?? "no reading"}.`);
  return parts.join(" ");
}

export type ViewChoice = "3d" | "2d" | null;

export function benchView({ webgl, choice }: { webgl: boolean; choice: ViewChoice }): "3d" | "2d" {
  if (!webgl) return "2d";
  return choice ?? "3d";
}

export function hasWebGL(makeCanvas: () => HTMLCanvasElement = () => document.createElement("canvas")): boolean {
  try {
    const c = makeCanvas();
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}
