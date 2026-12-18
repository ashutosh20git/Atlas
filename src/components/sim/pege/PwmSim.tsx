"use client";
import { useMemo, useState } from "react";
import { spwm } from "@/lib/sim/pege/pwm";
import { Plot } from "../Plot";
import { SimFrame } from "../../SimFrame";
import { SimTask } from "../SimTask";
import { Stats } from "../Stats";
import { Stepper } from "../Stepper";
import { IdealNote } from "./Choice";

const VDC = 24;

export function PwmSim({ subject, slug }: { subject: string; slug: string }) {
  const [m, setM] = useState(0.8);
  const [mf, setMf] = useState(9);
  const r = useMemo(() => spwm({ vdc: VDC, m, mf, n: 6000 }), [m, mf]);
  const step = 6;
  const idx = r.t.map((_, i) => i).filter((i) => i % step === 0);
  const ref: [number, number][] = idx.map((i) => [r.t[i] * 360, r.ref[i]]);
  const car: [number, number][] = idx.map((i) => [r.t[i] * 360, r.carrier[i]]);
  const out: [number, number][] = r.t.map((t, i) => [t * 360, r.out[i]]);
  const summary = `Sinusoidal PWM, bipolar switching, DC link ${VDC} V, modulation index ${m}, frequency ratio ${mf}. Fundamental peak ${r.fundamental.toFixed(2)} V.`;
  return (
    <SimFrame summary={summary} task={<p>Raise the modulation index past 1 and watch how the fundamental stops following m × Vdc.</p>}>
      <div className="flex flex-wrap items-end gap-6">
        <Stepper label="Modulation index m" value={m} min={0.1} max={2} step={0.1} onChange={setM} format={(v) => v.toFixed(1)} />
        <Stepper label="Frequency ratio mf" value={mf} min={3} max={21} step={2} onChange={setMf} />
      </div>
      <IdealNote>
        Scheme: sinusoidal PWM with bipolar switching. The output is +Vdc when the sine reference is above the triangular carrier, and −Vdc otherwise. DC link {VDC} V, ideal switches, no dead time.
      </IdealNote>
      <Plot
        title="Reference and carrier"
        height={200}
        x={{ label: "Output angle (degrees)", min: 0, max: 360, ticks: [0, 90, 180, 270, 360] }}
        y={{ label: "Normalised", min: -2, max: 2 }}
        series={[
          { label: "Sine reference", points: ref, style: "main" },
          { label: "Triangle carrier", points: car, style: "dashed" },
        ]}
      />
      <Plot
        title="Inverter output"
        height={200}
        x={{ label: "Output angle (degrees)", min: 0, max: 360, ticks: [0, 90, 180, 270, 360] }}
        y={{ label: "Voltage (V)", min: -30, max: 30 }}
        series={[{ label: "Output voltage", points: out, style: "main", step: true }]}
      />
      <div className="mt-5">
        <Stats items={[["Fundamental peak", `${r.fundamental.toFixed(2)} V`], ["m × Vdc", `${(m * VDC).toFixed(2)} V`], ["Square-wave limit (4/π) Vdc", `${((4 / Math.PI) * VDC).toFixed(2)} V`]]} cols={3} />
      </div>
      <SimTask
        subject={subject}
        slug={slug}
        ready={m >= 1.5}
        waiting={<p>Raise m to 1.5 or more.</p>}
        question="Why does the fundamental grow less than m × Vdc once m is above 1?"
        options={[
          { id: "a", text: "The reference is taller than the carrier near its peaks, so some carrier crossings disappear and the output tends towards a square wave, which has a fixed maximum fundamental.", correct: true },
          { id: "b", text: "The DC link voltage drops when m is above 1." },
          { id: "c", text: "The carrier frequency halves." },
        ]}
        hint="Look at the reference near 90°: does it still cross the carrier?"
      />
    </SimFrame>
  );
}
