"use client";
import { useState } from "react";
import { blankMatches, type ParsedProgram, type ProgramSegment } from "@/lib/content/program";
import { Button } from "./Button";

/** The program with blanks to type into. The full program comes from the same file. */
export function CodeBlanks({ program, filename }: { program: ParsedProgram; filename: string }) {
  const [typed, setTyped] = useState<string[]>(() => program.answers.map(() => ""));
  const [checked, setChecked] = useState(false);
  const [showFull, setShowFull] = useState(false);
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const right = program.answers.map((a, i) => blankMatches(typed[i], a));
  const score = right.filter(Boolean).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(program.full);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  const renderLine = (segs: ProgramSegment[], li: number) => (
    <span key={li} className="block min-h-6">
      {segs.map((s, si) =>
        s.kind === "text" ? (
          <span key={si}>{s.text}</span>
        ) : (
          <span key={si} className="inline-flex items-baseline">
            <input
              aria-label={`Blank ${s.id + 1}`}
              aria-invalid={checked && !right[s.id] ? true : undefined}
              value={typed[s.id]}
              onChange={(e) => {
                const next = [...typed];
                next[s.id] = e.target.value;
                setTyped(next);
                setChecked(false);
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              style={{ width: `${Math.max(s.answer.length, 4) + 2}ch` }}
              className={`mx-0.5 rounded-sm border-b-2 bg-page px-1 font-mono ${
                checked ? (right[s.id] ? "border-ink bg-ok" : "border-ink bg-error") : "border-control"
              }`}
            />
            {checked ? <span className="sr-only">{right[s.id] ? "correct" : "not correct"}</span> : null}
          </span>
        ),
      )}
    </span>
  );

  return (
    <div>
      {showFull ? (
        <pre className="overflow-x-auto rounded-sm border border-line bg-side p-4 font-mono text-sm leading-6">
          <code>{program.full}</code>
        </pre>
      ) : (
        <div>
          {program.mainStart > 0 ? (
            <details className="mb-2 rounded-sm border border-line">
              <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm">
                Helper functions at the top of the file ({program.mainStart} lines,{" "}
                {program.lines.slice(0, program.mainStart).flat().filter((x) => x.kind === "blank").length} blanks)
              </summary>
              <pre className="overflow-x-auto border-t border-line bg-side p-4 font-mono text-sm leading-7">
                <code>{program.lines.slice(0, program.mainStart).map((segs, i) => renderLine(segs, i))}</code>
              </pre>
            </details>
          ) : null}
          <pre className="overflow-x-auto rounded-sm border border-line bg-side p-4 font-mono text-sm leading-7">
            <code>{program.lines.slice(program.mainStart).map((segs, i) => renderLine(segs, i + program.mainStart))}</code>
          </pre>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {!showFull ? (
          <Button onClick={() => setChecked(true)} disabled={typed.every((t) => t.trim() === "")}>
            Check blanks
          </Button>
        ) : null}
        <Button onClick={() => setShowFull((v) => !v)}>{showFull ? "Back to the blanks" : "Show full program"}</Button>
        <Button onClick={copy}>Copy full program</Button>
        <p className="text-sm text-muted" aria-live="polite">
          {copied === "done" ? `Copied. Save it as ${filename}.` : copied === "failed" ? "Copy did not work here. Use Show full program and select the text." : ""}
          {checked && !showFull ? `${score} of ${program.answers.length} blanks correct.${score < program.answers.length ? " Wrong ones are marked." : ""}` : ""}
        </p>
      </div>
    </div>
  );
}
