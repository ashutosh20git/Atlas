"use client";
import { useMemo, useState } from "react";
import { dmc } from "@/lib/sim/dmc";
import { Button } from "../Button";
import { DataTable, td, th } from "../DataTable";
import { SimFrame } from "../SimFrame";
import { SimTask } from "./SimTask";
import { Stats } from "./Stats";
import { Stepper } from "./Stepper";

const START = { px1: 0.6, a: 0.8, b: 0.3 };
const f2 = (v: number) => v.toFixed(2);
const f4 = (v: number) => v.toFixed(4);

/** Binary channel diagram: x1, x2 on the left, y1, y2 on the right, P(y|x) on each arrow. */
function ChannelDiagram({ px, ch }: { px: number[]; ch: number[][] }) {
  const y = [40, 140];
  const lines = [
    { from: 0, to: 0, p: ch[0][0], lx: 150, ly: 30 },
    { from: 0, to: 1, p: ch[0][1], lx: 105, ly: 70 },
    { from: 1, to: 0, p: ch[1][0], lx: 105, ly: 118 },
    { from: 1, to: 1, p: ch[1][1], lx: 150, ly: 160 },
  ];
  return (
    <svg viewBox="0 0 300 180" className="w-full max-w-sm" role="img" aria-label={`Channel diagram. P(y1|x1) ${f2(ch[0][0])}, P(y2|x1) ${f2(ch[0][1])}, P(y1|x2) ${f2(ch[1][0])}, P(y2|x2) ${f2(ch[1][1])}.`}>
      <defs>
        <marker id="dmc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 10 5 0 10z" fill="var(--color-ink)" />
        </marker>
      </defs>
      {lines.map((l) => (
        <g key={`${l.from}${l.to}`}>
          <line x1="80" y1={y[l.from]} x2="238" y2={y[l.to]} stroke="var(--color-ink)" strokeWidth={0.75 + 2.5 * l.p} markerEnd="url(#dmc-arrow)" opacity={l.p === 0 ? 0.25 : 1} />
          <text x={l.lx} y={l.ly} fontSize="14" fill="var(--color-ink)" className="font-mono" paintOrder="stroke" stroke="white" strokeWidth="4">
            {f2(l.p)}
          </text>
        </g>
      ))}
      {[0, 1].map((i) => (
        <g key={i}>
          <text x="8" y={y[i] + 5} fontSize="15" fill="var(--color-ink)">x{i + 1}</text>
          <text x="28" y={y[i] + 5} fontSize="14" fill="var(--color-muted)" className="font-mono">{f2(px[i])}</text>
          <text x="250" y={y[i] + 5} fontSize="15" fill="var(--color-ink)">y{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}

export function DmcSim({ subject, slug }: { subject: string; slug: string }) {
  const [s, setS] = useState(START);
  const px = [s.px1, 1 - s.px1];
  const ch = [
    [s.a, 1 - s.a],
    [s.b, 1 - s.b],
  ];
  const r = useMemo(() => dmc([s.px1, 1 - s.px1], [[s.a, 1 - s.a], [s.b, 1 - s.b]]), [s]);
  const zero = r.I < 1e-9 && r.HX > 0;
  const summary = `P(x) ${f2(px[0])}, ${f2(px[1])}. Channel rows ${f2(s.a)} ${f2(1 - s.a)} and ${f2(s.b)} ${f2(1 - s.b)}. H(X) ${f4(r.HX)}, H(Y) ${f4(r.HY)}, H(X,Y) ${f4(r.HXY)}, H(Y|X) ${f4(r.HYgX)}, H(X|Y) ${f4(r.HXgY)}, I(X;Y) ${f4(r.I)} bits.`;

  return (
    <SimFrame summary={summary} task={<p>Set the source and the channel. Make the mutual information I(X;Y) exactly zero, then explain what the receiver learns.</p>}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">Try:</span>
        <Button onClick={() => setS({ px1: 0.5, a: 0.9, b: 0.1 })}>BSC, p = 0.1</Button>
        <Button onClick={() => setS(START)}>Starting values</Button>
      </div>
      <div className="grid gap-6 rounded-sm border border-line p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Stepper label="P(x1)" value={s.px1} min={0} max={1} step={0.05} onChange={(v) => setS({ ...s, px1: v })} format={f2} />
          <p className="text-sm text-muted">P(x2) = 1 − P(x1) = {f2(px[1])}. Each channel row keeps adding up to 1.</p>
          <div className="flex flex-wrap gap-6">
            <Stepper label="P(y1 | x1)" value={s.a} min={0} max={1} step={0.05} onChange={(v) => setS({ ...s, a: v })} format={f2} />
            <Stepper label="P(y1 | x2)" value={s.b} min={0} max={1} step={0.05} onChange={(v) => setS({ ...s, b: v })} format={f2} />
          </div>
        </div>
        <div className="flex items-center justify-center">
          <ChannelDiagram px={px} ch={ch} />
        </div>
      </div>

      <div className="mt-5">
        <DataTable caption="Joint probabilities P(x, y) and output probabilities P(y)">
          <thead>
            <tr>
              <th scope="col" className={th}>P(x, y)</th>
              <th scope="col" className={th}>y1</th>
              <th scope="col" className={th}>y2</th>
            </tr>
          </thead>
          <tbody>
            {r.joint.map((row, i) => (
              <tr key={i}>
                <th scope="row" className={`${td} font-semibold`}>x{i + 1}</th>
                {row.map((v, j) => (
                  <td key={j} className={`${td} font-mono`}>{f4(v)}</td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className={`${td} font-semibold`}>P(y)</th>
              {r.py.map((v, j) => (
                <td key={j} className={`${td} font-mono font-semibold`}>{f4(v)}</td>
              ))}
            </tr>
          </tbody>
        </DataTable>
      </div>

      <div className="mt-5">
        <Stats
          cols={6}
          items={[
            ["H(X)", f4(r.HX)],
            ["H(Y)", f4(r.HY)],
            ["H(X,Y)", f4(r.HXY)],
            ["H(Y|X)", f4(r.HYgX)],
            ["H(X|Y)", f4(r.HXgY)],
            ["I(X;Y)", f4(r.I)],
          ]}
        />
      </div>

      <SimTask
        subject={subject}
        slug={slug}
        ready={zero}
        waiting={<p>{r.HX === 0 ? "With P(x1) at 0 or 1 the source sends no information at all. Keep a mixed source and change the channel instead." : `I(X;Y) is ${f4(r.I)} bits. Keep changing the channel.`}</p>}
        question="I(X;Y) is zero. What does the receiver learn about the input?"
        options={[
          { id: "a", text: "Nothing: both inputs give the same output probabilities, so seeing y says nothing about x.", correct: true },
          { id: "b", text: "Everything: with no information lost, the receiver knows x exactly." },
          { id: "c", text: "Half of the source information, because there are two outputs." },
        ]}
        hint="Compare the two rows of the channel. If they are equal, does y depend on x at all?"
      />
    </SimFrame>
  );
}
