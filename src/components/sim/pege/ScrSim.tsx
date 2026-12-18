"use client";
import { useState } from "react";
import { SCR_DEFAULTS, scrCurve, vbo } from "@/lib/sim/pege/scr";
import { Plot } from "../Plot";
import { SimFrame } from "../../SimFrame";
import { SimTask } from "../SimTask";
import { Stats } from "../Stats";
import { Stepper } from "../Stepper";
import { IdealNote } from "./Choice";

export function ScrSim({ subject, slug }: { subject: string; slug: string }) {
  const [ig, setIg] = useState(0);
  const [tried, setTried] = useState<Set<number>>(new Set([0]));
  const p = SCR_DEFAULTS;
  const pts = (g: number): [number, number][] => scrCurve(g).map((x) => [x.v, x.i * 1000]);
  const change = (v: number) => {
    setIg(v);
    setTried((s) => new Set(s).add(v));
  };
  const summary = `Gate current ${ig} mA. Break-over voltage ${vbo(ig).toFixed(1)} V. Latching current ${p.il * 1000} mA, holding current ${p.ih * 1000} mA.`;
  return (
    <SimFrame summary={summary} task={<p>Raise the gate current in steps and note the break-over voltage each time. Then explain the difference between the latching and holding currents.</p>}>
      <Stepper label="Gate current IG (mA)" value={ig} min={0} max={20} step={5} onChange={change} />
      <IdealNote>
        Illustrative curve, not a datasheet. Assumed: VBO with no gate current {p.vbo0} V, gate current for diode-like turn-on {p.igt} mA, latching current IL {p.il * 1000} mA, holding current IH {p.ih * 1000} mA, on-state drop about {p.vOn} V. Your kit&apos;s SCR will have its own values.
      </IdealNote>
      <Plot
        title={`Forward V-I curve, IG = ${ig} mA`}
        x={{ label: "Anode-cathode voltage VAK (V)", min: 0, max: 45 }}
        y={{ label: "Anode current IA (mA)", min: 0, max: 300 }}
        series={[
          { label: `IG = ${ig} mA`, points: pts(ig), style: "main" },
          ...(ig !== 0 ? [{ label: "IG = 0 mA", points: pts(0), style: "dashed" as const }] : []),
        ]}
        markers={[{ x: vbo(ig), y: 0, label: `VBO ${vbo(ig).toFixed(1)} V` }]}
      />
      <div className="mt-5">
        <Stats items={[["Break-over voltage VBO", `${vbo(ig).toFixed(1)} V`], ["Latching current IL", `${p.il * 1000} mA`], ["Holding current IH", `${p.ih * 1000} mA`], ["On-state drop", `about ${p.vOn} V`]]} />
      </div>
      <SimTask
        subject={subject}
        slug={slug}
        ready={tried.size >= 3}
        waiting={<p>Try at least three gate currents.</p>}
        question="Why is the latching current larger than the holding current?"
        options={[
          { id: "a", text: "To turn on, the internal transistor action must build up enough to sustain itself once the gate pulse is removed; once fully on, a smaller current is enough to keep it on.", correct: true },
          { id: "b", text: "The holding current is measured with the gate still connected." },
          { id: "c", text: "They are the same current measured on different meters." },
        ]}
        hint="One is about turning on and staying on after the gate pulse ends; the other is about staying on later."
      />
    </SimFrame>
  );
}
