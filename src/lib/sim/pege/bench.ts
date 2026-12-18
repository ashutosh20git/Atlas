// Virtual practice bench (guide 8.2), one setup per PEGE experiment (benches.ts).
// Pure state machine shared by the 3D and 2D views: wire in order, the supply stays off until
// the wiring is complete, disconnecting anything switches it off, readings only while powered.
// TEAM MUST CONFIRM: a PEGE teacher checks each connection order and the meter and CRO probing
// for the lab's real kits before release.

/** The teacher who confirmed the orders and probing for the lab's kits. null until then (never invent one). */
export const BENCH_CONFIRMED_BY: string | null = null;

export type ItemKind = "ac-supply" | "dc-supply" | "kit" | "load" | "meter" | "cro" | "control" | "panel" | "lamp";

export type BenchItem = {
  id: string;
  kind: ItemKind;
  label: string;
  sub: string;
  /** Position on the table: x across (−4.5 to 4.5), z towards the student (−1.5 to 2.2). */
  at: [number, number];
  /** Number of devices drawn on a kit board. */
  devices?: number;
};
export type BenchLink = { id: string; label: string; from: string; to: string };
export type BenchControl = { id: string; label: string; short: string; min: number; max: number; step: number; initial: number; show: (v: number) => string };
export type BenchColumn = { key: string; label: string; csv: string; digits: number };
export type Values = Record<string, number>;
export type Memory = Record<string, number | boolean>;

export type BenchSetup = {
  key: string;
  /** What is switched on and off ("supply", "lamp"). */
  supplyName: string;
  /** Items that show On or Off. */
  supplies: string[];
  items: BenchItem[];
  links: BenchLink[];
  controls: BenchControl[];
  columns: BenchColumn[];
  reading: (v: Values, mem: Memory) => Record<string, number>;
  /** Meter displays while powered, by item id. */
  meters?: (v: Values, mem: Memory) => Record<string, string>;
  /** Device state that depends on history (an SCR stays on above IH). Run after every change. */
  settle?: (v: Values, mem: Memory, powered: boolean) => Memory;
  scope?: { probe: string; trace: (v: Values, n: number) => number[]; min: number; max: number; caption: (v: Values) => string };
  /** What the readings assume, shown under the table. */
  note: string;
  csvName: string;
};

export type BenchState = { connected: string[]; powered: boolean; values: Values; mem: Memory; readings: Record<string, number>[]; message: string };
export type BenchAction =
  | { type: "connect"; link: string }
  | { type: "disconnect"; link: string }
  | { type: "power"; on: boolean }
  | { type: "set"; control: string; value: number }
  | { type: "record" }
  | { type: "clear" };

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function initialBench(b: BenchSetup): BenchState {
  const values = Object.fromEntries(b.controls.map((c) => [c.id, c.initial]));
  return { connected: [], powered: false, values, mem: b.settle ? b.settle(values, {}, false) : {}, readings: [], message: `Start with the ${b.supplyName}, which is off.` };
}

const settled = (b: BenchSetup, s: BenchState): BenchState => (b.settle ? { ...s, mem: b.settle(s.values, s.mem, s.powered) } : s);

function snap(c: BenchControl, v: number) {
  const clamped = Math.min(c.max, Math.max(c.min, v));
  return Number((c.min + Math.round((clamped - c.min) / c.step) * c.step).toFixed(6));
}

export function bench(b: BenchSetup, s: BenchState, a: BenchAction): BenchState {
  const nameOf = (id: string) => b.links.find((l) => l.id === id)?.label ?? id;
  switch (a.type) {
    case "connect": {
      if (s.connected.includes(a.link)) return s;
      const next = b.links[s.connected.length];
      if (!next) return s;
      if (next.id !== a.link) return { ...s, message: `Connect in order. Next: ${lower(next.label)}.` };
      const connected = [...s.connected, a.link];
      return { ...s, connected, message: connected.length === b.links.length ? "Wiring complete. Have it checked, then switch on." : `Connected: ${nameOf(a.link)}.` };
    }
    case "disconnect": {
      if (!s.connected.includes(a.link)) return s;
      // Removing a link also removes everything wired after it.
      const idx = s.connected.indexOf(a.link);
      return settled(b, { ...s, connected: s.connected.slice(0, idx), powered: false, message: `Disconnected. The ${b.supplyName} has been switched off.` });
    }
    case "power": {
      if (!a.on) return settled(b, { ...s, powered: false, message: `${upper(b.supplyName)} off.` });
      if (s.connected.length < b.links.length) {
        const next = b.links[s.connected.length];
        return { ...s, powered: false, message: `The ${b.supplyName} stays off until the wiring is complete. Still to connect: ${lower(next.label)}.` };
      }
      return settled(b, { ...s, powered: true, message: `${upper(b.supplyName)} on. Set ${b.controls.map((c) => c.short).join(" and ")} and record readings.` });
    }
    case "set": {
      const c = b.controls.find((x) => x.id === a.control);
      if (!c || !Number.isFinite(a.value)) return s;
      return settled(b, { ...s, values: { ...s.values, [c.id]: snap(c, a.value) } });
    }
    case "record": {
      if (!s.powered) return { ...s, message: `Switch the ${b.supplyName} on to take a reading.` };
      const r = b.reading(s.values, s.mem);
      return { ...s, readings: [...s.readings, r], message: `Recorded ${b.controls.map((c) => `${c.short} = ${c.show(s.values[c.id])}`).join(", ")}.` };
    }
    case "clear":
      return { ...s, readings: [] };
  }
}

export function readingsCsv(b: BenchSetup, rows: Record<string, number>[]) {
  return [b.columns.map((c) => c.csv).join(","), ...rows.map((r) => b.columns.map((c) => r[c.key].toFixed(c.digits)).join(","))].join("\n") + "\n";
}
