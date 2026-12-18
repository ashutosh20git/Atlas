"use client";
import { useMemo, useState } from "react";
import { average, rms } from "@/lib/sim/pege/converters";
import { chopper, chopperWave } from "@/lib/sim/pege/chopper";
import { Plot } from "../Plot";
import { SimFrame } from "../../SimFrame";
import { SimTask } from "../SimTask";
import { Stats } from "../Stats";
import { Stepper } from "../Stepper";
import { IdealNote } from "./Choice";

export function ChopperSim({ subject, slug }: { subject: string; slug: string }) {
  const [vs, setVs] = useState(24);
  const [d, setD] = useState(0.5);
  const w = useMemo(() => chopperWave(vs, d, 3, 200), [vs, d]);
  const f = chopper(vs, d);
  const pts: [number, number][] = w.t.map((t, i) => [t, w.v[i]]);
  const summary = `DC input ${vs} V, duty cycle ${d}. Average output ${f.vdc.toFixed(2)} V, RMS output ${f.vrms.toFixed(2)} V.`;
  return (
    <SimFrame summary={summary} task={<p>Set the duty cycle so the average output is a quarter of the input. Compare the average and RMS values.</p>}>
      <div className="flex flex-wrap items-end gap-6">
        <Stepper label="DC input Vs (V)" value={vs} min={6} max={48} step={6} onChange={setVs} />
        <Stepper label="Duty cycle D" value={d} min={0} max={1} step={0.05} onChange={setD} format={(v) => v.toFixed(2)} />
      </div>
      <IdealNote>Ideal step-down (type A) chopper with a resistive load: the MOSFET is either fully on or fully off. Real kit readings will be lower because of the MOSFET drop.</IdealNote>
      <Plot
        title={`Chopper output, D = ${d.toFixed(2)}`}
        x={{ label: "Time (switching periods)", min: 0, max: 3, ticks: [0, 1, 2, 3] }}
        y={{ label: "Voltage (V)", min: 0, max: 50 }}
        series={[{ label: "Load voltage", points: pts, style: "main", step: true }]}
      />
      <div className="mt-5">
        <Stats items={[["Vdc = D Vs", `${f.vdc.toFixed(2)} V`], ["Vrms = √D Vs", `${f.vrms.toFixed(2)} V`], ["Vdc from the waveform", `${average(w.v).toFixed(2)} V`], ["Vrms from the waveform", `${rms(w.v).toFixed(2)} V`]]} />
      </div>
      <SimTask
        subject={subject}
        slug={slug}
        ready={Math.abs(d - 0.25) < 1e-9}
        waiting={<p>Find the duty cycle that gives a quarter of the input on average.</p>}
        question="At D = 0.25 the average is a quarter of Vs, but the RMS is half of Vs. Why is the RMS larger?"
        options={[
          { id: "a", text: "RMS squares the voltage before averaging: the pulses are at full Vs, so the square averages to D Vs², and its root is √D Vs.", correct: true },
          { id: "b", text: "The meter adds the ripple twice." },
          { id: "c", text: "RMS only counts the time the switch is off." },
        ]}
        hint="Square the waveform first: what is its average then?"
      />
    </SimFrame>
  );
}
