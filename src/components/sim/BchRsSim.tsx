"use client";
import { useId, useState } from "react";
import { bchDecode, bchEncode, rsDecode, rsEncode } from "@/lib/sim/bch-rs";
import { bin4, gf } from "@/lib/sim/gf16";
import { Button } from "../Button";
import { DataTable, td, th } from "../DataTable";
import { SimFrame } from "../SimFrame";
import { Bits } from "./Bits";
import { SimTask } from "./SimTask";
import { Stats } from "./Stats";

const BCH_MSG = [1, 0, 1, 1, 0, 0, 1];
const RS_MSG = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const sym = (a: number) => (a === 0 ? "0" : `α${gf.log[a] === 1 ? "" : gf.log[a]}`.replace("α0", "1"));
const statusText = { "no-errors": "no errors", corrected: "corrected", failed: "decoder failure" } as const;

function BchPart({ errors, setErrors }: { errors: number[]; setErrors: (e: number[]) => void }) {
  const c = bchEncode(BCH_MSG);
  const r = c.map((b, i) => (errors.includes(i) ? b ^ 1 : b));
  const d = bchDecode(r);
  const right = d.codeword.join("") === c.join("");
  const outcome = d.status === "failed" ? "Failure reported" : right ? "Right codeword" : "Wrong codeword, no warning";
  return (
    <>
      <div className="space-y-4">
        <div>
          <p className="mb-1 text-sm text-muted">Codeword for message 1011001 (message, then 8 parity bits)</p>
          <Bits bits={c} label="BCH codeword" />
        </div>
        <div>
          <p className="mb-1 text-sm text-muted">Received (click bits to add errors)</p>
          <Bits bits={r} label="Received bits" marked={errors} onToggle={(i) => setErrors(errors.includes(i) ? errors.filter((x) => x !== i) : [...errors, i])} />
        </div>
        <div>
          <p className="mb-1 text-sm text-muted">Decoder output</p>
          <Bits bits={d.codeword} label="Decoded codeword" marked={d.errorPositions} />
        </div>
      </div>
      <div className="mt-5">
        <Stats
          items={[
            ["Errors added", String(errors.length)],
            ["S1, S3", `${sym(d.syndromes[0])}, ${sym(d.syndromes[2])}`],
            ["Locator degree", String(d.lambda.length - 1)],
            ["Outcome", errors.length ? outcome : "No errors"],
          ]}
        />
      </div>
    </>
  );
}

function RsPart() {
  const [errs, setErrs] = useState<Record<number, number>>({});
  const [pattern, setPattern] = useState(0b1111);
  const id = useId();
  const c = rsEncode(RS_MSG);
  const r = c.map((v, i) => v ^ (errs[i] ?? 0));
  const d = rsDecode(r);
  const right = d.codeword.join() === c.join();
  const bitsFlipped = Object.values(errs).reduce((s, e) => s + e.toString(2).split("").filter((x) => x === "1").length, 0);
  const toggle = (i: number) => {
    const next = { ...errs };
    if (next[i]) delete next[i];
    else next[i] = pattern;
    setErrs(next);
  };
  return (
    <>
      <fieldset className="mb-4">
        <legend className="text-sm text-muted">Error to add when you click a symbol</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {[
            [0b1111, "Burst: all 4 bits"],
            [0b0001, "One bit"],
          ].map(([v, label]) => (
            <label key={v} className={`inline-flex min-h-11 cursor-pointer items-center rounded-sm border px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${pattern === v ? "border-accent bg-selected font-semibold" : "border-control"}`}>
              <input type="radio" className="sr-only" name={`${id}-pattern`} checked={pattern === v} onChange={() => setPattern(v as number)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <DataTable caption="RS (15,11) symbols: sent, received and decoded">
        <thead>
          <tr>
            <th scope="col" className={th}>Symbol</th>
            <th scope="col" className={th}>Sent</th>
            <th scope="col" className={th}>Received</th>
            <th scope="col" className={th}>Decoded</th>
          </tr>
        </thead>
        <tbody>
          {c.map((v, i) => (
            <tr key={i}>
              <th scope="row" className={`${td} font-semibold`}>
                <button type="button" aria-pressed={Boolean(errs[i])} aria-label={`Symbol ${i + 1}, ${errs[i] ? "has an error" : "add an error"}`} onClick={() => toggle(i)} className={`min-h-11 min-w-14 rounded-sm border px-2 ${errs[i] ? "border-ink bg-error underline decoration-2" : "border-control"}`}>
                  {i + 1}
                </button>
                {i === 10 ? <span className="ml-2 text-sm font-normal text-muted">last message symbol</span> : null}
              </th>
              <td className={`${td} font-mono`}>{bin4(v)}</td>
              <td className={`${td} font-mono ${errs[i] ? "font-semibold" : ""}`}>{bin4(r[i])}{errs[i] ? " changed" : ""}</td>
              <td className={`${td} font-mono`}>{bin4(d.codeword[i])}</td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      <div className="mt-5">
        <Stats
          items={[
            ["Symbols in error", String(Object.keys(errs).length)],
            ["Bits flipped", String(bitsFlipped)],
            ["Decoder", statusText[d.status]],
            ["Result", Object.keys(errs).length === 0 ? "no errors" : d.status === "failed" ? "failure reported" : right ? "right codeword" : "wrong codeword"],
          ]}
        />
      </div>
    </>
  );
}

export function BchRsSim({ subject, slug }: { subject: string; slug: string }) {
  const [code, setCode] = useState<"bch" | "rs">("bch");
  const [errors, setErrors] = useState<number[]>([]);
  const id = useId();
  const c = bchEncode(BCH_MSG);
  const d = bchDecode(c.map((b, i) => (errors.includes(i) ? b ^ 1 : b)));
  const wrong = errors.length === 3 && d.status !== "failed" && d.codeword.join("") !== c.join("");
  const summary =
    code === "bch"
      ? `BCH (15,7). ${errors.length} bit errors at positions ${errors.map((e) => e + 1).join(", ") || "none"}. Decoder: ${statusText[d.status]}.`
      : "RS (15,11) over GF(16). Click symbols to add errors.";

  return (
    <SimFrame summary={summary} task={<p>Add errors and watch the decoder. In BCH (15,7), find a pattern of three errors that is decoded to a wrong codeword without any warning, then explain why.</p>}>
      <fieldset className="mb-4 flex flex-wrap gap-2">
        <legend className="sr-only">Code</legend>
        {(["bch", "rs"] as const).map((m) => (
          <label key={m} className={`inline-flex min-h-11 cursor-pointer items-center rounded-sm border px-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${code === m ? "border-accent bg-selected font-semibold" : "border-control"}`}>
            <input type="radio" className="sr-only" name={`${id}-code`} checked={code === m} onChange={() => setCode(m)} />
            {m === "bch" ? "BCH (15,7), bits" : "RS (15,11), symbols"}
          </label>
        ))}
        <Button onClick={() => setErrors([])}>Clear errors</Button>
      </fieldset>
      <div className="rounded-sm border border-line p-4">{code === "bch" ? <BchPart errors={errors} setErrors={setErrors} /> : <RsPart />}</div>

      <SimTask
        subject={subject}
        slug={slug}
        ready={wrong}
        waiting={<p>In BCH, add exactly three errors. If the decoder reports a failure, move one error and try again.</p>}
        question="Three errors gave a wrong codeword with no warning. Why?"
        options={[
          { id: "a", text: "The received word is within 2 bits of a different codeword, since d_min = 5. The decoder cannot tell this apart from 2 errors on that codeword.", correct: true },
          { id: "b", text: "The decoder has a bug for three errors." },
          { id: "c", text: "BCH codes only check the parity bits, not the message." },
        ]}
        hint="Count how many bits separate the wrong codeword from the received word."
      />
    </SimFrame>
  );
}
