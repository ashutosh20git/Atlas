// Virtual bench for Expt 4 (guide 8.2). Pure state machine shared by the 3D and 2D views.
// TEAM MUST CONFIRM: a PEGE teacher checks this order and the CRO probing for the real kit.

/** The teacher who confirmed the order and probing for the lab's kit. null until then (never invent one). */
export const BENCH_CONFIRMED_BY: string | null = null;
import { rmsR, round2, semiVdcR } from "./converters";

export const LINKS = [
  { id: "supply-bridge", label: "Isolated supply to the SCR bridge (AC input)" },
  { id: "bridge-load", label: "SCR bridge output to the R load" },
  { id: "cro-load", label: "CRO probe across the R load, ground to the load's negative end" },
  { id: "gate-trigger", label: "Gate trigger circuit to the SCR gates" },
] as const;
export type LinkId = (typeof LINKS)[number]["id"];

export type Reading = { alpha: number; vdc: number; vrms: number };
export type BenchState = { connected: LinkId[]; powered: boolean; alpha: number; readings: Reading[]; message: string };
export type BenchAction =
  | { type: "connect"; link: LinkId }
  | { type: "disconnect"; link: LinkId }
  | { type: "power"; on: boolean }
  | { type: "alpha"; deg: number }
  | { type: "record" }
  | { type: "clear" };

export const VS = 24;
export const initialBench: BenchState = { connected: [], powered: false, alpha: 90, readings: [], message: "Start with the supply, which is off." };

const nameOf = (id: LinkId) => LINKS.find((l) => l.id === id)!.label;

export function bench(s: BenchState, a: BenchAction): BenchState {
  switch (a.type) {
    case "connect": {
      if (s.connected.includes(a.link)) return s;
      const next = LINKS[s.connected.length];
      if (next.id !== a.link) return { ...s, message: `Connect in order. Next: ${next.label.charAt(0).toLowerCase()}${next.label.slice(1)}.` };
      const connected = [...s.connected, a.link];
      return { ...s, connected, message: connected.length === LINKS.length ? "Wiring complete. Have it checked, then switch on." : `Connected: ${nameOf(a.link)}.` };
    }
    case "disconnect": {
      if (!s.connected.includes(a.link)) return s;
      // Removing a link also removes everything wired after it.
      const idx = s.connected.indexOf(a.link);
      return { ...s, connected: s.connected.slice(0, idx), powered: false, message: "Disconnected. The supply has been switched off." };
    }
    case "power": {
      if (!a.on) return { ...s, powered: false, message: "Supply off." };
      if (s.connected.length < LINKS.length) {
        const next = LINKS[s.connected.length];
        return { ...s, powered: false, message: `The supply stays off until the wiring is complete. Still to connect: ${next.label.charAt(0).toLowerCase()}${next.label.slice(1)}.` };
      }
      return { ...s, powered: true, message: "Supply on. Set α and record readings." };
    }
    case "alpha":
      return { ...s, alpha: Math.min(180, Math.max(0, Math.round(a.deg))) };
    case "record": {
      if (!s.powered) return { ...s, message: "Switch the supply on to take a reading." };
      const r = { alpha: s.alpha, vdc: round2(semiVdcR(VS, s.alpha)), vrms: round2(rmsR(VS, s.alpha)) };
      return { ...s, readings: [...s.readings, r], message: `Recorded α = ${r.alpha}°.` };
    }
    case "clear":
      return { ...s, readings: [] };
  }
}

export function readingsCsv(rows: Reading[]) {
  return ["alpha_deg,vdc_V,vrms_V", ...rows.map((r) => `${r.alpha},${r.vdc.toFixed(2)},${r.vrms.toFixed(2)}`)].join("\n") + "\n";
}
