"use client";
import dynamic from "next/dynamic";
import { Component, useReducer, useState, type ReactNode } from "react";
import { bench, BENCH_CONFIRMED_BY, initialBench, readingsCsv, type BenchAction, type BenchSetup, type BenchState } from "@/lib/sim/pege/bench";
import { benchSummary, benchView, hasWebGL, meterTexts, type ViewChoice } from "@/lib/sim/pege/bench-view";
import { Button } from "../../Button";
import { DataTable, td, th } from "../../DataTable";
import { Stepper } from "../Stepper";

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

// 2D drawing: the same table positions as the 3D scene, seen from above.
const W = 640;
const H = 300;
const BW = 132;
const BH = 56;
const px = (x: number) => ((x + 4.6) / 9.2) * (W - BW) + BW / 2;
const pz = (z: number) => ((z + 1.4) / 3.4) * (H - BH) + BH / 2;

function Drawing2D({ setup, s }: { setup: BenchSetup; s: BenchState }) {
  const at = Object.fromEntries(setup.items.map((i) => [i.id, { x: px(i.at[0]), y: pz(i.at[1]) }]));
  const meters = meterTexts(setup, s);
  return (
    <>
      <div className="mt-4 overflow-x-auto" role="region" aria-label="Bench drawing (scrolls sideways on small screens)" tabIndex={0}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[520px]" role="img" aria-label={`Bench drawing. ${benchSummary(setup, s)}`}>
          {setup.links.map((l) => {
            const a = at[l.from];
            const b = at[l.to];
            const on = s.connected.includes(l.id);
            return <line key={l.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? "var(--color-accent)" : "var(--color-control)"} strokeWidth={on ? 4 : 2} strokeDasharray={on ? undefined : "6 6"} />;
          })}
          {setup.items.map((i) => {
            const c = at[i.id];
            const sub = setup.supplies.includes(i.id) ? (s.powered ? "On" : "Off") : i.kind === "meter" ? (meters[i.id] ?? i.sub) : i.sub;
            return (
              <g key={i.id}>
                <rect x={c.x - BW / 2} y={c.y - BH / 2} width={BW} height={BH} rx="4" fill="var(--color-page)" stroke="var(--color-ink)" strokeWidth="1.5" />
                <text x={c.x} y={c.y - 4} textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--color-ink)">{i.label}</text>
                <text x={c.x} y={c.y + 16} textAnchor="middle" fontSize="14" fill="var(--color-muted)">{sub}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="mt-1 text-sm text-muted">Solid lines are connected; dashed lines are not yet connected.</p>
    </>
  );
}

export function Bench({ setup }: { setup: BenchSetup }) {
  const [s, dispatch] = useReducer((st: BenchState, a: BenchAction) => bench(setup, st, a), setup, initialBench);
  // The bench mounts only in the browser, so WebGL can be checked once here.
  const [webgl, setWebgl] = useState(() => hasWebGL());
  const [choice, setChoice] = useState<ViewChoice>(null);
  const view = benchView({ webgl, choice });
  const next = setup.links[s.connected.length];
  const meters = meterTexts(setup, s);
  const meterItems = setup.items.filter((i) => i.kind === "meter");
  const supply = setup.supplyName;
  const download = () => {
    const url = URL.createObjectURL(new Blob([readingsCsv(setup, s.readings)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = setup.csvName;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section aria-labelledby="bench" className="mt-6">
      <h3 id="bench" className="text-lg font-semibold">Virtual bench</h3>
      <p className="mt-2 max-w-[70ch] rounded-sm border border-line bg-side px-3 py-2">
        <span className="font-semibold">Safety.</span> On the real bench, switch off and have your wiring checked before power on. This simulation does not replace lab supervision.
        {BENCH_CONFIRMED_BY ? null : " The connection order and meter and CRO probing shown here are not yet confirmed by a PEGE teacher for the lab's kit."}
      </p>

      {view === "3d" ? (
        <>
          <div role="img" aria-label={`3D bench. ${benchSummary(setup, s)}`} className="mt-4 h-[240px] overflow-hidden rounded-sm border border-line sm:h-[380px]">
            <GLBoundary onFail={() => setWebgl(false)}>
              <Bench3D setup={setup} state={s} onConnect={(link) => dispatch({ type: "connect", link })} />
            </GLBoundary>
          </div>
          <p className="mt-1 text-sm text-muted">
            Drag sideways to turn the bench. Click the faint cable to connect it, or use the steps below. Connected cables are solid.
            {setup.scope ? " The CRO screen shows the output once the supply is on." : " The meters show readings once the supply is on."}
          </p>
        </>
      ) : (
        <>
          {webgl ? null : <p className="mt-4 text-sm text-muted">This browser cannot show the 3D bench, so it shows the 2D drawing.</p>}
          <Drawing2D setup={setup} s={s} />
        </>
      )}
      {webgl ? (
        <div className="mt-2">
          <Button onClick={() => setChoice(view === "3d" ? "2d" : "3d")}>{view === "3d" ? "Show the 2D drawing" : "Show the 3D view"}</Button>
        </div>
      ) : null}

      <ol className="mt-4 space-y-2">
        {setup.links.map((l, i) => {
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
        <Button onClick={() => dispatch({ type: "power", on: !s.powered })}>{s.powered ? `Switch ${supply} off` : `Switch ${supply} on`}</Button>
        {setup.controls.map((c) => (
          <Stepper key={c.id} label={c.label} value={s.values[c.id]} min={c.min} max={c.max} step={c.step} format={(v) => (c.step < 1 ? v.toFixed(c.step < 0.1 ? 2 : 1) : String(v))} onChange={(v) => dispatch({ type: "set", control: c.id, value: v })} />
        ))}
        <Button variant="primary" onClick={() => dispatch({ type: "record" })}>Record reading</Button>
      </div>
      {meterItems.length ? (
        <p className="mt-3">
          {meterItems.map((m) => (
            <span key={m.id} className="mr-4 inline-block">
              {m.label} ({m.sub}): <span className="font-mono">{meters[m.id] ?? "no reading"}</span>
            </span>
          ))}
        </p>
      ) : null}
      <p className="mt-3 font-semibold" role="status">{s.message}</p>

      {s.readings.length ? (
        <div className="mt-4">
          <DataTable caption="Observation table">
            <thead>
              <tr>
                {setup.columns.map((c) => (
                  <th key={c.key} scope="col" className={th}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.readings.map((r, i) => (
                <tr key={i}>
                  {setup.columns.map((c) => (
                    <td key={c.key} className={`${td} font-mono`}>{r[c.key].toFixed(c.digits)}</td>
                  ))}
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
      <p className="mt-3 max-w-[70ch] text-sm text-muted">{setup.note}</p>
    </section>
  );
}
