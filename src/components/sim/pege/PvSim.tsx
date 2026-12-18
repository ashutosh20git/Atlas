"use client";
import { useMemo, useState } from "react";
import { PV_DEFAULTS, pvCurve } from "@/lib/sim/pege/pv";
import { Plot } from "../Plot";
import { SimFrame } from "../../SimFrame";
import { SimTask } from "../SimTask";
import { Stats } from "../Stats";
import { Stepper } from "../Stepper";
import { IdealNote } from "./Choice";

export function PvSim({ subject, slug }: { subject: string; slug: string }) {
  const [g, setG] = useState(1000);
  const [t, setT] = useState(25);
  const [seen, setSeen] = useState<Set<string>>(new Set(["1000-25"]));
  const c = useMemo(() => pvCurve(g, t), [g, t]);
  const ref = useMemo(() => pvCurve(1000, 25), []);
  const p = PV_DEFAULTS;
  const upd = (ng: number, nt: number) => {
    setG(ng);
    setT(nt);
    setSeen((s) => new Set(s).add(`${ng}-${nt}`));
  };
  const ff = c.mpp.p / (c.isc * c.voc || 1);
  const summary = `Irradiance ${g} W per square metre, cell temperature ${t} °C. Isc ${c.isc.toFixed(2)} A, Voc ${c.voc.toFixed(2)} V, maximum power ${c.mpp.p.toFixed(1)} W at ${c.mpp.v.toFixed(1)} V.`;
  const changedG = [...seen].some((k) => k.split("-")[0] !== "1000");
  const changedT = [...seen].some((k) => k.split("-")[1] !== "25");
  return (
    <SimFrame summary={summary} task={<p>Change the irradiance, then the temperature. Note which one mainly moves the current and which mainly moves the voltage.</p>}>
      <div className="flex flex-wrap items-end gap-6">
        <Stepper label="Irradiance G (W/m²)" value={g} min={200} max={1000} step={100} onChange={(v) => upd(v, t)} />
        <Stepper label="Cell temperature (°C)" value={t} min={0} max={75} step={5} onChange={(v) => upd(g, v)} />
      </div>
      <IdealNote>
        Single-diode model with assumed parameters for a 36-cell module, not a datasheet: Isc {p.iscRef} A and Voc {p.vocRef} V at 1000 W/m² and 25 °C, Isc coefficient +{p.ki} A/°C, Voc coefficient {p.kv} V/°C, ideality {p.n}, series resistance {p.rs} Ω, shunt resistance {p.rsh} Ω.
      </IdealNote>
      <Plot
        title="I-V curve"
        x={{ label: "Voltage (V)", min: 0, max: 24 }}
        y={{ label: "Current (A)", min: 0, max: 5.5 }}
        series={[
          { label: `${g} W/m², ${t} °C`, points: c.pts.map((x) => [x.v, x.i]), style: "main" },
          { label: "Reference, 1000 W/m², 25 °C", points: ref.pts.map((x) => [x.v, x.i]), style: "dashed" },
        ]}
        markers={[{ x: c.mpp.v, y: c.mpp.i, label: "MPP" }]}
      />
      <Plot
        title="P-V curve"
        x={{ label: "Voltage (V)", min: 0, max: 24 }}
        y={{ label: "Power (W)", min: 0, max: 90 }}
        series={[
          { label: `${g} W/m², ${t} °C`, points: c.pts.map((x) => [x.v, x.p]), style: "main" },
          { label: "Reference, 1000 W/m², 25 °C", points: ref.pts.map((x) => [x.v, x.p]), style: "dashed" },
        ]}
        markers={[{ x: c.mpp.v, y: c.mpp.p, label: `${c.mpp.p.toFixed(1)} W` }]}
      />
      <div className="mt-5">
        <Stats
          items={[
            ["Short-circuit current", `${c.isc.toFixed(2)} A`],
            ["Open-circuit voltage", `${c.voc.toFixed(2)} V`],
            ["Maximum power", `${c.mpp.p.toFixed(1)} W`],
            ["Voltage at MPP", `${c.mpp.v.toFixed(1)} V`],
            ["Current at MPP", `${c.mpp.i.toFixed(2)} A`],
            ["Fill factor", ff.toFixed(2)],
          ]}
          cols={6}
        />
      </div>
      <SimTask
        subject={subject}
        slug={slug}
        ready={changedG && changedT}
        waiting={<p>Change both the irradiance and the temperature at least once.</p>}
        question="Why does a hot panel give less power even in full sun?"
        options={[
          { id: "a", text: "Heat raises the diode's saturation current, so the open-circuit voltage falls; the small rise in current does not make up for it.", correct: true },
          { id: "b", text: "Heat reduces the light reaching the cells." },
          { id: "c", text: "Heat makes the short-circuit current fall sharply." },
        ]}
        hint="Compare Voc and Isc at 25 °C and at a higher temperature."
      />
    </SimFrame>
  );
}
