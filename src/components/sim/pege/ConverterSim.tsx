"use client";
import { useMemo, useState } from "react";
import { average, converterWave, fullVdcRLContinuous, rms, rmsR, semiVdcR, vmOf, type CircuitType, type Load } from "@/lib/sim/pege/converters";
import { Plot } from "../Plot";
import { SimFrame } from "../../SimFrame";
import { SimTask } from "../SimTask";
import { Stats } from "../Stats";
import { Stepper } from "../Stepper";
import { Choice, IdealNote } from "./Choice";

const VS = 24;
const f2 = (x: number) => (Math.round(x * 100) / 100 + 0).toFixed(2);

function wavePoints(type: CircuitType, load: Load, alpha: number) {
  const w = converterWave({ type, load, vs: VS, alphaDeg: alpha, n: 720 });
  const out: [number, number][] = w.theta.map((t, i) => [(t * 180) / Math.PI, w.v[i]]);
  const supply: [number, number][] = w.theta.map((t) => [(t * 180) / Math.PI, vmOf(VS) * Math.sin(t)]);
  return { out, supply, v: converterWave({ type, load, vs: VS, alphaDeg: alpha }).v };
}

const NAMES: Record<CircuitType, string> = { semi: "Semi-converter", full: "Full converter", ac: "AC voltage regulator" };

export function ConverterSim({ subject, slug, type, children }: { subject: string; slug: string; type: CircuitType; children?: React.ReactNode }) {
  const [alpha, setAlpha] = useState(60);
  const [load, setLoad] = useState<Load>("R");
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const eff: Load = type === "ac" ? "R" : load;
  const w = useMemo(() => wavePoints(type, eff, alpha), [type, eff, alpha]);
  const vdc = average(w.v);
  const vr = rms(w.v);
  const formulaVdc = type === "ac" ? 0 : eff === "RL" && type === "full" ? fullVdcRLContinuous(VS, alpha) : semiVdcR(VS, alpha);
  // Full converter, continuous current: the output is ±Vm sin θ, so its RMS is Vs. Otherwise the R-load formula.
  const formulaVrms = eff === "RL" && type === "full" ? VS : rmsR(VS, alpha);
  const note = (a: number, l: Load) => setSeen((s) => new Set(s).add(`${type === "ac" ? "R" : l}-${a > 90 ? "over" : "under"}`));
  const changeAlpha = (a: number) => {
    setAlpha(a);
    note(a, load);
  };
  const changeLoad = (l: Load) => {
    setLoad(l);
    note(alpha, l);
  };

  const summary = `${NAMES[type]}, ${eff === "R" ? "R load" : "highly inductive load"}, firing angle ${alpha} degrees. Average output ${f2(vdc)} V, RMS output ${f2(vr)} V.`;

  const task =
    type === "ac" ? (
      <p>Change α and watch the output. Read the RMS voltage at 0°, 60°, 90° and 120°, then explain why a DC voltmeter across the load reads zero.</p>
    ) : type === "semi" ? (
      <p>Find the α at which Vdc is half of its value at 0°. Then switch to the inductive load with α above 90° and compare with the full converter.</p>
    ) : (
      <p>With the R load, set α above 90°. Then switch to the highly inductive load and watch what happens to Vdc.</p>
    );

  return (
    <SimFrame summary={summary} task={task}>
      <div className="flex flex-wrap items-end gap-6">
        <Stepper label="Firing angle α (degrees)" value={alpha} min={0} max={180} step={15} onChange={changeAlpha} />
        {type !== "ac" ? (
          <Choice<Load>
            label="Load"
            value={load}
            onChange={changeLoad}
            options={[
              { id: "R", text: "Resistive (R)" },
              { id: "RL", text: "Highly inductive (RL)" },
            ]}
          />
        ) : null}
      </div>
      <IdealNote>
        Ideal switches, 24 V RMS supply (Vm = {f2(vmOf(VS))} V). {eff === "RL" ? "The inductive load is taken as large enough that the current never falls to zero." : "Resistive load."} Real kit readings will be lower because of device drops.
        {type === "semi" ? " The semi-converter's freewheeling diode clamps the output at zero, so it never goes negative." : ""}
      </IdealNote>
      <Plot
        title={`${NAMES[type]} output, α = ${alpha}°`}
        x={{ label: "Supply angle θ (degrees)", min: 0, max: 360, ticks: [0, 90, 180, 270, 360] }}
        y={{ label: "Voltage (V)", min: -36, max: 36 }}
        series={[
          { label: "Supply voltage", points: w.supply, style: "dashed" },
          { label: "Load voltage", points: w.out, style: "main" },
        ]}
      />
      <div className="mt-5">
        <Stats
          items={[
            ["Vdc from the waveform", `${f2(vdc)} V`],
            [type === "ac" ? "Vdc expected" : "Vdc from the formula", `${f2(formulaVdc)} V`],
            ["Vrms from the waveform", `${f2(vr)} V`],
            ["Vrms from the formula", `${f2(formulaVrms)} V`],
          ]}
        />
      </div>
      {children}
      <SimTask
        subject={subject}
        slug={slug}
        ready={type === "ac" ? alpha >= 60 : type === "semi" ? alpha === 90 || seen.has("RL-over") : seen.has("RL-over")}
        waiting={<p>{type === "ac" ? "Set α to 60° or more." : type === "semi" ? "Set α to the angle that halves Vdc, or try the inductive load past 90°." : "Try the highly inductive load with α above 90°."}</p>}
        question={
          type === "ac"
            ? "Why is the average of the AC regulator's output zero even though its RMS is not?"
            : type === "semi"
              ? "Why can the semi-converter's output never go negative, even with an inductive load?"
              : "With the inductive load and α above 90°, why does the full converter's Vdc go negative?"
        }
        options={
          type === "ac"
            ? [
                { id: "a", text: "Each positive half-cycle is matched by an equal negative half-cycle, so they cancel in the average; RMS squares them, so they add.", correct: true },
                { id: "b", text: "The SCRs block all the current, so there is no output." },
                { id: "c", text: "RMS is measured with a different meter, so it is always larger." },
              ]
            : type === "semi"
              ? [
                  { id: "a", text: "The freewheeling path (diodes) shorts the load whenever the supply would make it negative, so the output is held at zero instead.", correct: true },
                  { id: "b", text: "The firing angle is limited to 90°." },
                  { id: "c", text: "An inductor cannot store energy in a semi-converter." },
                ]
              : [
                  { id: "a", text: "The inductor keeps the current flowing, so the SCR pair stays on after the supply reverses and the load sees part of the negative half-cycle.", correct: true },
                  { id: "b", text: "The SCRs fire twice each half-cycle." },
                  { id: "c", text: "The load resistor becomes negative." },
                ]
        }
        hint={type === "ac" ? "Look at the shape over a whole cycle: how much area is above zero, and how much below?" : "Look at what the output does between θ = 0 and θ = α in each half."}
      />
    </SimFrame>
  );
}
