"use client";
import { useId, useMemo, useState } from "react";
import { analyse, MAX_COUNT, MIN_COUNT, type Method } from "@/lib/sim/huffman";
import { markStep, recordOf, useProgress } from "@/lib/progress";
import { Button } from "./Button";
import { DataTable, td, th } from "./DataTable";
import { HuffmanTree } from "./HuffmanTree";
import { SimFrame } from "./SimFrame";

const LETTERS = "ABCDE";
const START = [6, 4, 3, 2, 1];
const PRESETS: { label: string; counts: number[]; method?: Method }[] = [
  { label: "Starting counts", counts: START },
  { label: "All equal", counts: [1, 1, 1, 1, 1] },
  { label: "Where Shannon-Fano falls short", counts: [15, 7, 6, 6, 5], method: "shannon-fano" },
];

const WHY = [
  { id: "a", text: "Every probability is now a power of one half, so each code length equals −log2 p.", correct: true },
  { id: "b", text: "The counts add up to 16.", correct: false },
  { id: "c", text: "Huffman coding always reaches 100% once the tree is balanced.", correct: false },
];

const fmt = (x: number, d: number) => x.toFixed(d);
// Tighter cells on phones so the Code column stays on screen at 360px.
const c = (cls: string) => cls.replace("px-3", "px-2 sm:px-3");
const wide = "hidden sm:table-cell";
const narrow = "sm:hidden";
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export function HuffmanSim({ subject, slug }: { subject: string; slug: string }) {
  const [counts, setCounts] = useState<number[]>(START);
  const [method, setMethod] = useState<Method>("huffman");
  const [choice, setChoice] = useState<string | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  const progress = useProgress();
  const taskDone = recordOf(progress, subject, slug).manual !== undefined;
  const r = useMemo(() => analyse(counts, method), [counts, method]);
  const groupId = useId();

  const setCount = (i: number, delta: number) =>
    setCounts((c) => c.map((v, j) => (j === i ? Math.min(MAX_COUNT, Math.max(MIN_COUNT, v + delta)) : v)));

  const methodName = method === "huffman" ? "Huffman" : "Shannon-Fano";
  const summary = `${methodName} code for counts ${counts.join(", ")}. Codes ${r.symbols
    .map((s) => `${LETTERS[s.index]} ${s.code}`)
    .join(", ")}. Entropy ${fmt(r.H, 3)} bits, average length ${fmt(r.L, 3)} bits, efficiency ${pct(r.efficiency)}.`;

  const answer = () => {
    setChecked(choice);
    if (WHY.find((w) => w.id === choice)?.correct) markStep(subject, slug, "manual");
  };

  return (
    <SimFrame
      summary={summary}
      task={
        <p>
          Change the counts until efficiency reaches exactly 100%, then answer why it happens. Counts go from {MIN_COUNT} to {MAX_COUNT}.
        </p>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <fieldset className="flex items-center gap-2">
          <legend className="sr-only">Coding method</legend>
          {(["huffman", "shannon-fano"] as const).map((m) => (
            <label
              key={m}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-sm border px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                method === m ? "border-accent bg-selected font-semibold" : "border-control"
              }`}
            >
              <input type="radio" name={`${groupId}-method`} value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
              {m === "huffman" ? "Huffman" : "Shannon-Fano"}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Try:</span>
          {PRESETS.slice(1).map((p) => (
            <Button
              key={p.label}
              onClick={() => {
                setCounts(p.counts);
                if (p.method) setMethod(p.method);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 rounded-sm border border-line xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <DataTable caption={`Symbols, counts and ${methodName} codes`}>
          <thead>
            <tr>
              <th scope="col" className={c(th)}>Symbol</th>
              <th scope="col" className={c(th)}>Count</th>
              <th scope="col" className={`${c(th)} ${wide}`}>p</th>
              <th scope="col" className={`${c(th)} ${wide}`}>−log2 p</th>
              <th scope="col" className={`${c(th)} ${narrow}`}>
                p<span className="block font-normal">−log2 p</span>
              </th>
              <th scope="col" className={c(th)}>Code</th>
            </tr>
          </thead>
          <tbody>
            {r.symbols.map((s) => (
              <tr key={s.index}>
                <th scope="row" className={`${c(td)} font-semibold`}>{LETTERS[s.index]}</th>
                <td className={`${c(td)} py-2`}>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      aria-label={`Decrease ${LETTERS[s.index]}`}
                      disabled={s.count <= MIN_COUNT}
                      onClick={() => setCount(s.index, -1)}
                      className="size-11 rounded-sm border border-control text-lg disabled:opacity-40"
                    >
                      −
                    </button>
                    <output className="w-6 text-center" aria-label={`Count of ${LETTERS[s.index]}`}>
                      {s.count}
                    </output>
                    <button
                      type="button"
                      aria-label={`Increase ${LETTERS[s.index]}`}
                      disabled={s.count >= MAX_COUNT}
                      onClick={() => setCount(s.index, 1)}
                      className="size-11 rounded-sm border border-control text-lg disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </td>
                <td className={`${c(td)} ${wide}`}>{fmt(s.p, 3)}</td>
                <td className={`${c(td)} ${wide}`}>{fmt(s.selfInfo, 2)}</td>
                <td className={`${c(td)} ${narrow}`}>
                  {fmt(s.p, 3)}
                  <span className="block text-sm text-muted">{fmt(s.selfInfo, 2)}</span>
                </td>
                <td className={`${c(td)} font-mono font-semibold`}>{s.code}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        <div className="flex items-center justify-center border-t border-line p-4 xl:border-t-0 xl:border-l">
          <HuffmanTree tree={r.tree} title={`${methodName} code tree. ${summary}`} />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
          {[
            ["Entropy H (bits)", fmt(r.H, 3)],
            ["Average length L (bits)", fmt(r.L, 3)],
            ["Efficiency", pct(r.efficiency)],
            ["Redundancy", pct(r.redundancy)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="text-lg font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <Button
          onClick={() => {
            setCounts(START);
            setMethod("huffman");
            setChoice(null);
            setChecked(null);
          }}
        >
          Reset counts
        </Button>
      </div>

      <div className="mt-6 border-t border-line pt-5" aria-live="polite">
        {taskDone ? (
          <p>
            <span className="font-semibold">Task complete.</span> Manual is marked done. Keep experimenting, or move on to the quiz.
          </p>
        ) : r.isOptimalExactly ? (
          <fieldset>
            <legend className="font-semibold">Efficiency is 100%. Why?</legend>
            <div className="mt-3 space-y-2">
              {WHY.map((w) => (
                <label key={w.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-sm border border-line px-3 py-2.5 hover:bg-side">
                  <input
                    type="radio"
                    name={`${groupId}-why`}
                    value={w.id}
                    checked={choice === w.id}
                    onChange={() => setChoice(w.id)}
                    className="mt-1 size-4 accent-accent"
                  />
                  <span>{w.text}</span>
                </label>
              ))}
            </div>
            {checked && !WHY.find((w) => w.id === checked)?.correct ? (
              <p className="mt-3 rounded-sm bg-error px-3 py-2">
                <span className="font-semibold">Not this one.</span> Look at the p column: what do 0.5, 0.25 and 0.125 have in common? Try again.
              </p>
            ) : null}
            <Button className="mt-3" onClick={answer} disabled={!choice}>
              Check answer
            </Button>
          </fieldset>
        ) : (
          <p className="text-muted">Efficiency is {pct(r.efficiency)}. Keep changing the counts.</p>
        )}
      </div>
    </SimFrame>
  );
}
