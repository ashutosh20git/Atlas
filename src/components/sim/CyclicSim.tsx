"use client";
import { useState } from "react";
import { cyclicEncodeSteps } from "@/lib/sim/cyclic-encoder";
import { Button } from "../Button";
import { DataTable, td, th } from "../DataTable";
import { SimFrame } from "../SimFrame";
import { Bits } from "./Bits";
import { SimTask } from "./SimTask";

const START = [1, 1, 0, 1];

/** Encoder for g(x) = x³ + x + 1: input → XOR → s0 → XOR → s1 → s2, feedback from s2. */
function Circuit({ state, feedback, input }: { state: number[]; feedback: number | null; input: number | null }) {
  const box = (x: number, label: string, v: number) => (
    <g>
      <rect x={x} y="40" width="56" height="44" rx="4" fill="var(--color-page)" stroke="var(--color-ink)" />
      <text x={x + 28} y="32" textAnchor="middle" fontSize="14" fill="var(--color-muted)">{label}</text>
      <text x={x + 28} y="69" textAnchor="middle" fontSize="20" className="font-mono" fill="var(--color-ink)">{v}</text>
    </g>
  );
  const xor = (cx: number) => (
    <g>
      <circle cx={cx} cy="62" r="11" fill="var(--color-page)" stroke="var(--color-ink)" />
      <path d={`M${cx - 11} 62h22M${cx} 51v22`} stroke="var(--color-ink)" />
    </g>
  );
  return (
    <svg viewBox="0 0 480 160" className="w-full min-w-[480px] max-w-xl" role="img" aria-label={`Shift-register encoder. Registers s0 ${state[0]}, s1 ${state[1]}, s2 ${state[2]}.${feedback !== null ? ` Last feedback ${feedback}.` : ""}`}>
      <defs>
        <marker id="cyc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 10 5 0 10z" fill="var(--color-ink)" />
        </marker>
      </defs>
      <g stroke="var(--color-ink)" fill="none" markerEnd="url(#cyc-arrow)">
        <path d="M60 62H89" />
        <path d="M111 62H128" />
        <path d="M184 62H213" />
        <path d="M235 62H262" />
        <path d="M318 62H346" />
      </g>
      {/* s2 is fed back to the first XOR; its output f goes to s0 and to the XOR before s1. */}
      <path d="M402 62H440V146H100V73" stroke="var(--color-ink)" fill="none" markerEnd="url(#cyc-arrow)" />
      <circle cx="120" cy="62" r="3" fill="var(--color-ink)" />
      <path d="M120 62V104H224V73" stroke="var(--color-ink)" fill="none" markerEnd="url(#cyc-arrow)" />
      {xor(100)}
      {xor(224)}
      {box(128, "s0", state[0])}
      {box(262, "s1", state[1])}
      {box(346, "s2", state[2])}
      <text x="4" y="58" fontSize="14" fill="var(--color-muted)">input</text>
      <text x="4" y="78" fontSize="16" className="font-mono" fill="var(--color-ink)">{input ?? "–"}</text>
      <text x="132" y="122" fontSize="14" fill="var(--color-muted)">feedback f = {feedback ?? "–"}</text>
    </svg>
  );
}

export function CyclicSim({ subject, slug }: { subject: string; slug: string }) {
  const [msg, setMsg] = useState<number[]>(START);
  const [clocks, setClocks] = useState(0);
  const full = cyclicEncodeSteps(msg);
  const shown = full.steps.slice(0, clocks);
  const state = clocks ? shown[clocks - 1].state : [0, 0, 0];
  const done = clocks === 4;
  const change = (i: number) => {
    setMsg(msg.map((b, j) => (j === i ? b ^ 1 : b)));
    setClocks(0);
  };
  const summary = `Message ${msg.join("")}. After ${clocks} clocks the registers s0 s1 s2 are ${state.join("")}.${done ? ` Parity ${full.parity.join("")}, codeword ${full.codeword.join("")}.` : ""}`;

  return (
    <SimFrame summary={summary} task={<p>Clock a message through the encoder, highest power first. Encode 1011 and explain why its parity is 000.</p>}>
      <div>
        <p className="mb-1 text-sm text-muted">Message, highest power first (click to change; this clears the registers)</p>
        <Bits bits={msg} label="Message bits" onToggle={change} />
      </div>

      <div className="mt-4 rounded-sm border border-line p-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Encoder circuit">
          <Circuit state={state} feedback={clocks ? shown[clocks - 1].feedback : null} input={clocks < 4 ? msg[clocks] : null} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setClocks(clocks + 1)} disabled={done}>
            {done ? "All 4 bits clocked in" : `Clock in bit ${clocks + 1}`}
          </Button>
          <Button onClick={() => setClocks(0)} disabled={clocks === 0}>Clear registers</Button>
        </div>
      </div>

      <div className="mt-5">
        <DataTable caption="Register contents after each clock">
          <thead>
            <tr>
              {["Clock", "Input", "Feedback", "s0", "s1", "s2"].map((h) => (
                <th key={h} scope="col" className={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={6} className={`${td} text-muted`}>Registers start at 0 0 0. Press “Clock in bit 1”.</td>
              </tr>
            ) : (
              shown.map((s, i) => (
                <tr key={i}>
                  <th scope="row" className={`${td} font-semibold`}>{i + 1}</th>
                  <td className={`${td} font-mono`}>{s.input}</td>
                  <td className={`${td} font-mono`}>{s.feedback}</td>
                  {s.state.map((v, j) => (
                    <td key={j} className={`${td} font-mono`}>{v}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      </div>

      {done ? (
        <div className="mt-4">
          <p className="mb-1 text-sm text-muted">Parity read as s2 s1 s0 = {full.parity.join("")}. Codeword:</p>
          <Bits bits={full.codeword} label="Codeword" />
        </div>
      ) : null}

      <SimTask
        subject={subject}
        slug={slug}
        ready={done && msg.join("") === "1011"}
        waiting={<p>{msg.join("") !== "1011" ? "Set the message to 1011 and clock all four bits." : "Clock all four bits in."}</p>}
        question="Message 1011 gives parity 000. Why?"
        options={[
          { id: "a", text: "1011 is x³ + x + 1, which is g(x) itself, so x³·m(x) divides exactly by g(x) and leaves no remainder.", correct: true },
          { id: "b", text: "The registers were not cleared before the message." },
          { id: "c", text: "Every message that starts with 1 gives parity 000." },
        ]}
        hint="Write 1011 as a polynomial, highest power first. Compare it with g(x)."
      />
    </SimFrame>
  );
}
