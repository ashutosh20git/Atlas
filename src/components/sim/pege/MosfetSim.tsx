"use client";
import { useState } from "react";
import { estimateVt, MOSFET_DEFAULTS, mosfetId } from "@/lib/sim/pege/mosfet";
import { DataTable, td, th } from "../../DataTable";
import { Plot } from "../Plot";
import { SimFrame } from "../../SimFrame";
import { SimTask } from "../SimTask";
import { Stats } from "../Stats";
import { Stepper } from "../Stepper";
import { IdealNote } from "./Choice";

const VDS = 15;

export function MosfetSim({ subject, slug }: { subject: string; slug: string }) {
  const [vgs, setVgs] = useState(5);
  const [rows, setRows] = useState<{ vgs: number; id: number }[]>([]);
  const p = MOSFET_DEFAULTS;
  const out = (g: number): [number, number][] => Array.from({ length: 61 }, (_, i) => [i * 0.25, mosfetId(g, i * 0.25)]);
  const transfer: [number, number][] = Array.from({ length: 81 }, (_, i) => [i * 0.1, mosfetId(i * 0.1, VDS)]);
  const idNow = mosfetId(vgs, VDS);
  const vt = estimateVt(rows);
  const record = () => setRows((r) => [...r.filter((x) => x.vgs !== vgs), { vgs, id: idNow }].sort((a, b) => a.vgs - b.vgs));
  const summary = `VGS ${vgs} V, VDS ${VDS} V, drain current ${idNow.toFixed(3)} A. ${rows.length} readings recorded.${Number.isFinite(vt) ? ` Estimated VT ${vt.toFixed(2)} V.` : ""}`;
  return (
    <SimFrame summary={summary} task={<p>Record the drain current at three or more gate voltages above threshold, then find VT from where the √ID line meets zero.</p>}>
      <div className="flex flex-wrap items-end gap-6">
        <Stepper label="Gate-source voltage VGS (V)" value={vgs} min={0} max={8} step={0.5} onChange={setVgs} format={(v) => v.toFixed(1)} />
        <button type="button" onClick={record} className="min-h-11 rounded-sm border border-control px-4 font-semibold hover:bg-side">
          Record reading
        </button>
      </div>
      <IdealNote>
        Illustrative square-law model, not a datasheet. Assumed: threshold VT = {p.vt} V, k = {p.k} A/V². Transfer readings are taken at VDS = {VDS} V, in saturation. Your kit&apos;s MOSFET will have its own values.
      </IdealNote>
      <Plot
        title="Output characteristics"
        x={{ label: "Drain-source voltage VDS (V)", min: 0, max: 15 }}
        y={{ label: "Drain current ID (A)", min: 0, max: 6.5 }}
        series={[
          { label: `VGS = ${vgs} V`, points: out(vgs), style: "main" },
          { label: `VGS = ${vgs + 1} V`, points: out(vgs + 1), style: "dashed" },
          { label: `VGS = ${Math.max(0, vgs - 1)} V`, points: out(Math.max(0, vgs - 1)), style: "thin" },
        ]}
      />
      <Plot
        title={`Transfer characteristic at VDS = ${VDS} V`}
        x={{ label: "Gate-source voltage VGS (V)", min: 0, max: 8 }}
        y={{ label: "Drain current ID (A)", min: 0, max: 6.5 }}
        series={[{ label: "ID against VGS", points: transfer, style: "main" }]}
        markers={[{ x: vgs, y: Math.min(6.5, idNow), label: `${idNow.toFixed(2)} A` }]}
      />
      <div className="mt-5">
        <Stats items={[["Drain current now", `${idNow.toFixed(3)} A`], ["Readings", String(rows.length)], ["VT from your readings", Number.isFinite(vt) ? `${vt.toFixed(2)} V` : "Need two readings above VT"]]} cols={3} />
      </div>
      {rows.length ? (
        <div className="mt-4">
          <DataTable caption="Recorded transfer readings">
            <thead>
              <tr>
                <th scope="col" className={th}>VGS (V)</th>
                <th scope="col" className={th}>ID (A)</th>
                <th scope="col" className={th}>√ID</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.vgs}>
                  <td className={`${td} font-mono`}>{r.vgs.toFixed(1)}</td>
                  <td className={`${td} font-mono`}>{r.id.toFixed(3)}</td>
                  <td className={`${td} font-mono`}>{Math.sqrt(r.id).toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      ) : null}
      <SimTask
        subject={subject}
        slug={slug}
        ready={rows.filter((r) => r.id > 0).length >= 3}
        waiting={<p>Record at least three readings with current flowing.</p>}
        question="Why plot √ID rather than ID to find VT?"
        options={[
          { id: "a", text: "In saturation ID grows with the square of (VGS − VT), so √ID is a straight line that meets zero exactly at VT.", correct: true },
          { id: "b", text: "√ID removes the effect of VDS completely in every region." },
          { id: "c", text: "The meter reads √ID directly." },
        ]}
        hint="Write the saturation equation and take the square root of both sides."
      />
    </SimFrame>
  );
}
