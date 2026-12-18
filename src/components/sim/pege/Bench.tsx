"use client";
import dynamic from "next/dynamic";
import { Component, useReducer, useState, type ReactNode } from "react";
import { bench, BENCH_CONFIRMED_BY, initialBench, LINKS, readingsCsv, type BenchState, type LinkId } from "@/lib/sim/pege/bench";
import { benchView, hasWebGL, type ViewChoice } from "@/lib/sim/pege/bench-view";
import { Button } from "../../Button";
import { DataTable, td, th } from "../../DataTable";
import { Stepper } from "../Stepper";

// Positions in the 2D bench drawing (the fallback when WebGL is missing, or by choice).
// Both views draw the same state from src/lib/sim/pege/bench.ts.
const BOX = {
  supply: { x: 20, y: 40, w: 150, h: 70, label: "Isolated supply", sub: "24 V AC" },
  bridge: { x: 240, y: 40, w: 160, h: 70, label: "SCR bridge kit", sub: "Full converter" },
  load: { x: 470, y: 40, w: 150, h: 70, label: "R load", sub: "Resistor" },
  cro: { x: 470, y: 170, w: 150, h: 70, label: "CRO", sub: "Across the load" },
  gate: { x: 240, y: 170, w: 160, h: 70, label: "Gate trigger", sub: "Firing circuit" },
} as const;
const WIRES: Record<LinkId, { x1: number; y1: number; x2: number; y2: number }> = {
  "supply-bridge": { x1: 170, y1: 75, x2: 240, y2: 75 },
  "bridge-load": { x1: 400, y1: 75, x2: 470, y2: 75 },
  "cro-load": { x1: 545, y1: 170, x2: 545, y2: 110 },
  "gate-trigger": { x1: 320, y1: 170, x2: 320, y2: 110 },
};

// three.js loads only when the 3D view is shown (guide 8.2, 12).
const Bench3D = dynamic(() => import("./Bench3D"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-muted">Loading the 3D bench.</div>,
});

/** If the 3D view fails at run time (for example a lost WebGL context), fall back to the 2D drawing. */
class GLBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function summary(s: BenchState) {
  const cro = s.powered && s.connected.includes("cro-load") ? `the CRO shows the load voltage for α = ${s.alpha}°` : "the CRO shows a flat line";
  return `Connected: ${s.connected.length} of ${LINKS.length}. Supply ${s.powered ? "on" : "off"}. ${cro[0].toUpperCase()}${cro.slice(1)}.`;
}

function Drawing2D({ s }: { s: BenchState }) {
  return (
    <>
      <div className="mt-4 overflow-x-auto" role="region" aria-label="Bench drawing (scrolls sideways on small screens)" tabIndex={0}>
        <svg viewBox="0 0 640 260" className="block w-full min-w-[520px]" role="img" aria-label={`Bench drawing. ${summary(s)}`}>
          {LINKS.map((l) => {
            const w = WIRES[l.id];
            const on = s.connected.includes(l.id);
            return <line key={l.id} {...w} stroke={on ? "var(--color-accent)" : "var(--color-control)"} strokeWidth={on ? 4 : 2} strokeDasharray={on ? undefined : "6 6"} />;
          })}
          {Object.entries(BOX).map(([k, b]) => (
            <g key={k}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="4" fill="var(--color-page)" stroke="var(--color-ink)" strokeWidth="1.5" />
              <text x={b.x + b.w / 2} y={b.y + 30} textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--color-ink)">{b.label}</text>
              <text x={b.x + b.w / 2} y={b.y + 52} textAnchor="middle" fontSize="14" fill="var(--color-muted)">
                {k === "supply" ? (s.powered ? "On" : "Off") : b.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="mt-1 text-sm text-muted">Solid lines are connected; dashed lines are not yet connected.</p>
    </>
  );
}

export function Bench() {
  const [s, dispatch] = useReducer(bench, initialBench);
  // The bench mounts only in the browser (ssr: false), so WebGL can be checked once here.
  const [webgl, setWebgl] = useState(() => hasWebGL());
  const [choice, setChoice] = useState<ViewChoice>(null);
  const view = benchView({ webgl, choice });
  const next = LINKS[s.connected.length];
  const download = () => {
    const url = URL.createObjectURL(new Blob([readingsCsv(s.readings)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "full-converter-readings.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section aria-labelledby="bench" className="mt-8 border-t border-line pt-6">
      <h3 id="bench" className="text-lg font-semibold">Virtual bench</h3>
      <p className="mt-2 max-w-[70ch] rounded-sm border border-line bg-side px-3 py-2">
        <span className="font-semibold">Safety.</span> On the real bench, switch off and have your wiring checked before power on. This simulation does not replace lab supervision.
        {BENCH_CONFIRMED_BY ? null : " The connection order and CRO probing shown here are not yet confirmed by a PEGE teacher for the lab's kit."}
      </p>

      {view === "3d" ? (
        <>
          <div role="img" aria-label={`3D bench. ${summary(s)}`} className="mt-4 h-[240px] overflow-hidden rounded-sm border border-line sm:h-[380px]">
            <GLBoundary onFail={() => setWebgl(false)}>
              <Bench3D state={s} onConnect={(link) => dispatch({ type: "connect", link })} />
            </GLBoundary>
          </div>
          <p className="mt-1 text-sm text-muted">
            Drag sideways to turn the bench. Click the faint cable to connect it, or use the steps below. Connected cables are solid. The CRO screen shows the load voltage once the supply is on.
          </p>
        </>
      ) : (
        <>
          {webgl ? null : <p className="mt-4 text-sm text-muted">This browser cannot show the 3D bench, so it shows the 2D drawing.</p>}
          <Drawing2D s={s} />
        </>
      )}
      {webgl ? (
        <div className="mt-2">
          <Button onClick={() => setChoice(view === "3d" ? "2d" : "3d")}>{view === "3d" ? "Show the 2D drawing" : "Show the 3D view"}</Button>
        </div>
      ) : null}

      <ol className="mt-4 space-y-2">
        {LINKS.map((l, i) => {
          const on = s.connected.includes(l.id);
          return (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2">
              <span>
                <span className="font-semibold">Step {i + 1}.</span> {l.label}. <span className="text-muted">{on ? "Connected." : "Not connected."}</span>
              </span>
              {on ? (
                <Button onClick={() => dispatch({ type: "disconnect", link: l.id })}>Disconnect</Button>
              ) : (
                <Button onClick={() => dispatch({ type: "connect", link: l.id })} disabled={next?.id !== l.id}>Connect</Button>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <Button onClick={() => dispatch({ type: "power", on: !s.powered })}>{s.powered ? "Switch supply off" : "Switch supply on"}</Button>
        <Stepper label="Firing angle α (degrees)" value={s.alpha} min={0} max={180} step={15} onChange={(v) => dispatch({ type: "alpha", deg: v })} />
        <Button variant="primary" onClick={() => dispatch({ type: "record" })}>Record reading</Button>
      </div>
      <p className="mt-3 font-semibold" role="status">{s.message}</p>

      {s.readings.length ? (
        <div className="mt-4">
          <DataTable caption="Observation table">
            <thead>
              <tr>
                <th scope="col" className={th}>α (degrees)</th>
                <th scope="col" className={th}>Vdc (V)</th>
                <th scope="col" className={th}>Vrms (V)</th>
              </tr>
            </thead>
            <tbody>
              {s.readings.map((r, i) => (
                <tr key={i}>
                  <td className={`${td} font-mono`}>{r.alpha}</td>
                  <td className={`${td} font-mono`}>{r.vdc.toFixed(2)}</td>
                  <td className={`${td} font-mono`}>{r.vrms.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button onClick={download}>Download readings (CSV)</Button>
            <Button onClick={() => dispatch({ type: "clear" })}>Clear readings</Button>
          </div>
        </div>
      ) : null}
      <p className="mt-3 text-sm text-muted">Readings are ideal values for an R load and a 24 V RMS supply. Real kit readings will be lower.</p>
    </section>
  );
}
