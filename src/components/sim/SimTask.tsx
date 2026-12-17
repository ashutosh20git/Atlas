"use client";
import { useId, useState, type ReactNode } from "react";
import { markStep, recordOf, useProgress } from "@/lib/progress";
import { Button } from "../Button";

export type WhyOption = { id: string; text: string; correct?: boolean };

/**
 * The finish of a simulator task: once `ready` is true, ask why; a right answer marks the
 * manual step done. Wrong answers get a hint and another try. Never colour alone.
 */
export function SimTask({
  subject,
  slug,
  ready,
  waiting,
  question,
  options,
  hint,
}: {
  subject: string;
  slug: string;
  ready: boolean;
  waiting: ReactNode;
  question: string;
  options: WhyOption[];
  hint: string;
}) {
  const progress = useProgress();
  const done = recordOf(progress, subject, slug).manual !== undefined;
  const [choice, setChoice] = useState<string | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  const id = useId();
  const check = () => {
    setChecked(choice);
    if (options.find((o) => o.id === choice)?.correct) markStep(subject, slug, "manual");
  };
  return (
    <div className="mt-6 border-t border-line pt-5" aria-live="polite">
      {done ? (
        <p>
          <span className="font-semibold">Task complete.</span> Manual is marked done. Keep experimenting, or move on to the quiz.
        </p>
      ) : ready ? (
        <fieldset>
          <legend className="font-semibold">{question}</legend>
          <div className="mt-3 space-y-2">
            {options.map((o) => (
              <label key={o.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-sm border border-line px-3 py-2.5 hover:bg-side">
                <input
                  type="radio"
                  name={`${id}-why`}
                  value={o.id}
                  checked={choice === o.id}
                  onChange={() => setChoice(o.id)}
                  className="mt-1 size-4 accent-accent"
                />
                <span>{o.text}</span>
              </label>
            ))}
          </div>
          {checked && !options.find((o) => o.id === checked)?.correct ? (
            <p className="mt-3 rounded-sm bg-error px-3 py-2">
              <span className="font-semibold">Not this one.</span> {hint}
            </p>
          ) : null}
          <Button className="mt-3" onClick={check} disabled={!choice}>
            Check answer
          </Button>
        </fieldset>
      ) : (
        <div className="text-muted">{waiting}</div>
      )}
    </div>
  );
}
