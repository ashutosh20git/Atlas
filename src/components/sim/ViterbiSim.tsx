"use client";
import { useState } from "react";
import { convEncode, STATES, viterbi } from "@/lib/sim/viterbi";
import { Button } from "../Button";
import { DataTable, td, th } from "../DataTable";
import { SimFrame } from "../SimFrame";
import { Bits } from "./Bits";
import { SimTask } from "./SimTask";
import { Stats } from "./Stats";

const START = [1, 0, 1, 1];
const GUIDE_FLIPS = [2, 7]; // the 3rd and 8th bits, as in the guide's example
const X = (t: number) => 44 + t * 86;
const Y = (s: number) => 34 + s * 52;
const pm = (v: number) => (v === Infinity ? "–" : String(v));

function Trellis({ r, upto }: { r: ReturnType<typeof viterbi>; upto: number }) {
  const final = upto === r.steps.length;
  const path = new Set(final ? r.survivorStates.slice(1).map((s, t) => `${t}:${r.survivorStates[t]}>${s}`) : []);
  return (
    <svg viewBox={`0 0 ${X(6) + 40} 220`} className="w-full min-w-[600px]" role="img" aria-label={`Trellis up to step ${upto}. ${final ? `Surviving path through states ${r.survivorStates.map((s) => STATES[s]).join(", ")}.` : ""}`}>
      {STATES.map((s, i) => (
        <text key={s} x="4" y={Y(i) + 5} fontSize="14" className="font-mono" fill="var(--color-muted)">{s}</text>
      ))}
      {r.steps.slice(0, upto).map((st, t) =>
        st.survivor.map((sv, to) => {
          const lost = st.discarded[to];
          return (
            <g key={`${t}-${to}`}>
              {lost ? <line x1={X(t)} y1={Y(lost.from)} x2={X(t + 1)} y2={Y(to)} stroke="var(--color-control)" strokeDasharray="4 4" /> : null}
              {sv ? (
                <line
                  x1={X(t)}
                  y1={Y(sv.from)}
                  x2={X(t + 1)}
                  y2={Y(to)}
                  stroke={path.has(`${t}:${sv.from}>${to}`) ? "var(--color-accent)" : "var(--color-ink)"}
                  strokeWidth={path.has(`${t}:${sv.from}>${to}`) ? 4 : 1.25}
                />
              ) : null}
            </g>
          );
        }),
      )}
      {Array.from({ length: 7 }, (_, t) =>
        STATES.map((_, s) => {
          const m = t === 0 ? (s === 0 ? 0 : Infinity) : t <= upto ? r.steps[t - 1].metrics[s] : null;
          return (
            <g key={`${t}${s}`}>
              <circle cx={X(t)} cy={Y(s)} r="12" fill="var(--color-page)" stroke={m === null || m === Infinity ? "var(--color-line)" : "var(--color-ink)"} />
              {m !== null ? (
                <text x={X(t)} y={Y(s) + 4} textAnchor="middle" fontSize="14" className="font-mono" fill="var(--color-ink)">{pm(m)}</text>
              ) : null}
            </g>
          );
        }),
      )}
      {r.steps.map((st, t) => (
        <text key={t} x={(X(t) + X(t + 1)) / 2} y="214" textAnchor="middle" fontSize="14" className="font-mono" fill="var(--color-muted)">{st.received.join("")}</text>
      ))}
    </svg>
  );
}

export function ViterbiSim({ subject, slug }: { subject: string; slug: string }) {
  const [msg, setMsg] = useState<number[]>(START);
  const [flips, setFlips] = useState<number[]>(GUIDE_FLIPS);
  const [upto, setUpto] = useState(0);
  const code = convEncode(msg);
  const rx = code.map((b, i) => (flips.includes(i) ? b ^ 1 : b));
  const r = viterbi(rx, 4);
  const right = r.decoded.join("") === msg.join("");
  const final = upto === r.steps.length;
  const summary = `Message ${msg.join("")}, sent ${code.join("")}, received ${rx.join("")}. ${final ? `Decoded ${r.decoded.join("")} with path metric ${r.pathMetric}, ${right ? "correct" : "wrong"}.` : `Showing step ${upto} of 6.`}`;
  const reset = (m = START, f = GUIDE_FLIPS) => {
    setMsg(m);
    setFlips(f);
    setUpto(0);
  };

  return (
    <SimFrame summary={summary} task={<p>Step through the trellis to decode the received word. Then flip received bits until decoding fails, and explain why.</p>}>
      <div className="space-y-4">
        <div>
          <p className="mb-1 text-sm text-muted">Message (click to change)</p>
          <Bits bits={msg} label="Message bits" onToggle={(i) => reset(msg.map((b, j) => (j === i ? b ^ 1 : b)), [])} />
        </div>
        <div>
          <p className="mb-1 text-sm text-muted">Sent, with two tail bits</p>
          <Bits bits={code} label="Encoded bits" group={2} />
        </div>
        <div>
          <p className="mb-1 text-sm text-muted">Received (click a bit to flip it)</p>
          <Bits
            bits={rx}
            label="Received bits"
            group={2}
            marked={flips}
            onToggle={(i) => {
              setFlips(flips.includes(i) ? flips.filter((x) => x !== i) : [...flips, i]);
              setUpto(0);
            }}
          />
          <p className="mt-1 text-sm text-muted">{flips.length ? `Flipped: bit ${[...flips].sort((a, b) => a - b).map((x) => x + 1).join(", bit ")}` : "No bits flipped."}</p>
        </div>
      </div>

      <div className="mt-4 rounded-sm border border-line">
        <div className="overflow-x-auto p-3" tabIndex={0} role="region" aria-label="Trellis diagram">
          <Trellis r={r} upto={upto} />
        </div>
        <p className="border-t border-line px-3 py-2 text-sm text-muted">
          Circles show path metrics. Solid lines are survivors; dashed lines were discarded. {final ? "The thick line is the decoded path." : ""}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => setUpto(Math.max(0, upto - 1))} disabled={upto === 0}>Step back</Button>
        <Button variant="primary" onClick={() => setUpto(upto + 1)} disabled={final}>
          {final ? "Decoding finished" : `Step ${upto + 1} of 6`}
        </Button>
        <Button onClick={() => setUpto(6)} disabled={final}>Show all steps</Button>
        <Button onClick={() => reset()}>Reset</Button>
      </div>

      {upto > 0 ? (
        <div className="mt-5">
          <DataTable caption="Path metric of each state after each step">
            <thead>
              <tr>
                <th scope="col" className={th}>Step</th>
                <th scope="col" className={th}>Received</th>
                {STATES.map((s) => (
                  <th key={s} scope="col" className={th}>State {s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.steps.slice(0, upto).map((st, t) => (
                <tr key={t}>
                  <th scope="row" className={`${td} font-semibold`}>{t + 1}</th>
                  <td className={`${td} font-mono`}>{st.received.join("")}</td>
                  {st.metrics.map((m, s) => (
                    <td key={s} className={`${td} font-mono`}>{pm(m)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      ) : null}

      {final ? (
        <div className="mt-5">
          <Stats items={[["Decoded", r.decoded.join("")], ["Path metric", String(r.pathMetric)], ["Bits flipped", String(flips.length)], ["Result", right ? "correct" : "wrong"]]} />
        </div>
      ) : null}

      <SimTask
        subject={subject}
        slug={slug}
        ready={final && !right}
        waiting={<p>{!final ? "Step through to the end first." : "Decoding is still correct. Flip more bits, or flip bits that are close together."}</p>}
        question="Decoding failed. Why?"
        options={[
          { id: "a", text: "The errors made a wrong path closer to the received word than the right one. With free distance 5, only two errors that are spread out are always corrected.", correct: true },
          { id: "b", text: "The decoder ran out of states to store the paths." },
          { id: "c", text: "The tail bits were flipped, and tail bits are never protected." },
        ]}
        hint="Compare the path metric of the decoded path with the number of bits you flipped."
      />
    </SimFrame>
  );
}
