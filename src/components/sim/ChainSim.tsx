"use client";
import { useId, useMemo, useState } from "react";
import { MAX_TEXT, runChain } from "@/lib/sim/text-chain";
import { Button } from "../Button";
import { DataTable, td, th } from "../DataTable";
import { SimFrame } from "../SimFrame";
import { SimTask } from "./SimTask";
import { Stats } from "./Stats";
import { Stepper } from "./Stepper";

const START = "Information theory tells us how few bits a message needs, and coding theory how to protect them.";

export function ChainSim({ subject, slug }: { subject: string; slug: string }) {
  const [text, setText] = useState(START);
  const [p, setP] = useState(0);
  const [seed, setSeed] = useState(1);
  const id = useId();
  const r = useMemo(() => (text.length ? runChain(text, { errorRate: p, seed, channelCoding: true }) : null), [text, p, seed]);
  const codedOk = r?.recovered === text;
  const uncodedOk = r?.uncoded.recovered === text;
  const summary = r
    ? `Error rate ${p}. ${r.sizes.textBits} text bits, ${r.sizes.huffmanBits} after Huffman, ${r.sizes.channelBits} after Hamming. ${r.bitErrorsAdded} errors added, ${r.blocksCorrected} blocks corrected. With coding the text is ${codedOk ? "intact" : "damaged"}; without coding it is ${uncodedOk ? "intact" : "damaged"}.`
    : "Type some text.";

  return (
    <SimFrame summary={summary} task={<p>Send the text through the chain. Find an error rate and seed where the text survives with Hamming coding but is damaged without it, then explain the damage.</p>}>
      <label htmlFor={`${id}-text`} className="block font-semibold">Text to send</label>
      <textarea
        id={`${id}-text`}
        value={text}
        maxLength={MAX_TEXT}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        className="mt-1 block w-full rounded-sm border border-control p-3"
        aria-describedby={`${id}-count`}
      />
      <p id={`${id}-count`} className="mt-1 text-sm text-muted">{text.length} of {MAX_TEXT} characters</p>

      <div className="mt-4 flex flex-wrap items-end gap-6">
        <Stepper label="Bit error rate p" value={p} min={0} max={0.1} step={0.005} onChange={setP} format={(v) => v.toFixed(3)} />
        <Stepper label="Random seed" value={seed} min={1} max={99} step={1} onChange={setSeed} />
        <Button onClick={() => { setText(START); setP(0); setSeed(1); }}>Reset</Button>
      </div>

      {r ? (
        <>
          <div className="mt-5">
            <DataTable caption="Size at each stage">
              <thead>
                <tr>
                  <th scope="col" className={th}>Stage</th>
                  <th scope="col" className={th}>Bits</th>
                  <th scope="col" className={th}>Compared with text</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Text, 8 bits per character", r.sizes.textBits],
                  ["After Huffman", r.sizes.huffmanBits],
                  ["After Hamming (7,4)", r.sizes.channelBits],
                ].map(([k, v]) => (
                  <tr key={k}>
                    <th scope="row" className={`${td} font-semibold`}>{k}</th>
                    <td className={`${td} font-mono`}>{v}</td>
                    <td className={`${td} font-mono`}>{((Number(v) / r.sizes.textBits) * 100).toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
          <div className="mt-5">
            <Stats items={[["Errors added", String(r.bitErrorsAdded)], ["Blocks corrected", String(r.blocksCorrected)], ["Bit errors left", String(r.residualBitErrors)], ["Errors, no coding", String(r.uncoded.bitErrors)]]} />
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            {[
              ["With Hamming (7,4)", r.recovered, codedOk],
              ["Without channel coding", r.uncoded.recovered, uncodedOk],
            ].map(([k, v, ok]) => (
              <section key={String(k)} className="rounded-sm border border-line p-3">
                <h3 className="font-semibold">{k}: <span className="font-normal">{ok ? "identical to the text sent" : "differs from the text sent"}</span></h3>
                <p className="mt-2 font-mono break-words whitespace-pre-wrap">{String(v)}</p>
              </section>
            ))}
          </div>
        </>
      ) : null}

      <SimTask
        subject={subject}
        slug={slug}
        ready={Boolean(r && codedOk && !uncodedOk && r.uncoded.bitErrors > 0)}
        waiting={<p>Raise the error rate or change the seed until only the uncoded text is damaged.</p>}
        question="Without channel coding, why is so much of the text damaged by only a few bit errors?"
        options={[
          { id: "a", text: "Huffman code words have different lengths and no separators, so one wrong bit can shift where every later code word starts.", correct: true },
          { id: "b", text: "Each bit error changes exactly one character, and there were many errors." },
          { id: "c", text: "The Huffman table is lost when a bit flips." },
        ]}
        hint="Look at where the damage starts in the uncoded text. Does it stop after one character?"
      />
    </SimFrame>
  );
}
