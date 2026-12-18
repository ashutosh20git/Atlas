// What the 3D and 2D bench views show, derived from the bench state machine (bench.ts).
// Pure, so both views agree and the rules are unit-tested.
import { LINKS, VS, type BenchState, type LinkId } from "./bench";
import { converterWave } from "./converters";

export type CableState = "connected" | "next" | "waiting";

export function cableStates(s: BenchState): Record<LinkId, CableState> {
  const next = LINKS[s.connected.length]?.id;
  return Object.fromEntries(LINKS.map((l) => [l.id, s.connected.includes(l.id) ? "connected" : l.id === next ? "next" : "waiting"])) as Record<LinkId, CableState>;
}

/** Load voltage on the CRO, one mains cycle (two output pulses). Flat until probed and powered. */
export function croTrace(s: BenchState, n = 240): number[] {
  if (!s.powered || !s.connected.includes("cro-load")) return Array.from({ length: n }, () => 0);
  return converterWave({ type: "full", load: "R", vs: VS, alphaDeg: s.alpha, n }).v;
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
