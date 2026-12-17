"use client";
import { useState } from "react";
import { lbc } from "@/lib/sim/linear-block";
import { Button } from "../Button";
import { SimFrame } from "../SimFrame";
import { Bits } from "./Bits";
import { Matrix } from "./Matrix";
import { SimTask } from "./SimTask";
import { Stats } from "./Stats";

const START = [1, 0, 1, 1];

export function LbcSim({ subject, slug }: { subject: string; slug: string }) {
  const [msg, setMsg] = useState<number[]>(START);
  const [flips, setFlips] = useState<number[]>([]);
  const c = lbc.encode(msg);
  const r = c.map((b, i) => (flips.includes(i) ? b ^ 1 : b));
  const d = lbc.decode(r);
  const right = d.corrected.join("") === c.join("");
  const status =
    flips.length === 0 ? "No errors" : d.errorPosition === null ? "Syndrome is zero" : right ? `Corrected bit ${d.errorPosition}` : `Flipped bit ${d.errorPosition}: wrong codeword`;
  const summary = `Message ${msg.join("")}, codeword ${c.join("")}, received ${r.join("")}, syndrome ${d.syndrome.join("")}. ${status}. Decoder output ${d.corrected.join("")}, ${right ? "correct" : "not the codeword sent"}.`;

  return (
    <SimFrame summary={summary} task={<p>Click bits of the received word to add errors. Flip two bits and explain why the correction comes out wrong.</p>}>
      <div className="flex flex-wrap gap-8 rounded-sm border border-line p-4">
        <Matrix name="G = [I | P]" rows={lbc.G} split={4} />
        <Matrix name="H = [Pᵀ | I]" rows={lbc.H} split={4} />
      </div>

      <div className="mt-5 space-y-4">
        <div>
          <p className="mb-1 text-sm text-muted">Message (click to change)</p>
          <Bits bits={msg} label="Message bits" onToggle={(i) => setMsg(msg.map((b, j) => (j === i ? b ^ 1 : b)))} />
        </div>
        <div>
          <p className="mb-1 text-sm text-muted">Codeword sent: message then parity</p>
          <Bits bits={c} label="Codeword" />
        </div>
        <div>
          <p className="mb-1 text-sm text-muted">Received word (click a bit to flip it)</p>
          <Bits bits={r} label="Received bits" marked={flips} onToggle={(i) => setFlips(flips.includes(i) ? flips.filter((x) => x !== i) : [...flips, i])} />
          <p className="mt-1 text-sm text-muted">{flips.length ? `Flipped: bit ${[...flips].sort((a, b) => a - b).map((x) => x + 1).join(", bit ")}` : "No bits flipped."}</p>
        </div>
        <div>
          <p className="mb-1 text-sm text-muted">Decoder output</p>
          <Bits bits={d.corrected} label="Corrected word" marked={d.errorPosition ? [d.errorPosition - 1] : []} />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <Stats
          items={[
            ["Syndrome", d.syndrome.join("")],
            ["Points to", d.errorPosition ? `bit ${d.errorPosition}` : "none"],
            ["Result", flips.length === 0 ? "no errors" : right ? "correct" : "wrong"],
            ["d_min", String(lbc.minDistance())],
          ]}
        />
        <Button onClick={() => { setMsg(START); setFlips([]); }}>Reset</Button>
      </div>

      <SimTask
        subject={subject}
        slug={slug}
        ready={flips.length === 2}
        waiting={<p>{flips.length < 2 ? "Flip two bits of the received word." : "Use exactly two flipped bits."}</p>}
        question="With two bits flipped, the decoder returns a wrong codeword. Why?"
        options={[
          { id: "a", text: "The syndrome is the sum of two columns of H, which equals a third column, so the decoder blames a bit that was correct.", correct: true },
          { id: "b", text: "The syndrome becomes 000, so the decoder thinks there is no error." },
          { id: "c", text: "The decoder corrects only the first bit it finds." },
        ]}
        hint="Add the two columns of H for the bits you flipped, mod 2. Which column of H do you get?"
      />
    </SimFrame>
  );
}
