"use client";
import { useId, useState } from "react";
import type { QuizQuestion as Q } from "@/lib/content/schema";
import { QUIZ_PASS } from "@/lib/progress-core";
import { recordOf, recordQuiz, useProgress } from "@/lib/progress";
import { Button } from "./Button";

/** One question with its explanation after answering. Colour is never the only signal. */
export function QuizQuestion({
  q,
  position,
  total,
  picked,
  onPick,
  revealed,
}: {
  q: Q;
  position: number;
  total: number;
  picked: string | null;
  onPick: (id: string) => void;
  revealed: boolean;
}) {
  const name = useId();
  const correct = picked === q.answerId;
  const answerText = q.options.find((o) => o.id === q.answerId)?.text;
  return (
    <fieldset>
      <legend className="w-full">
        <span className="block text-sm text-muted">
          Question {position} of {total}
        </span>
        <span className="mt-1 block text-lg font-semibold">{q.prompt}</span>
      </legend>
      <div className="mt-4 space-y-2">
        {q.options.map((o) => {
          const isAnswer = o.id === q.answerId;
          const isPicked = o.id === picked;
          const state = !revealed ? "" : isAnswer ? "border-ink bg-ok" : isPicked ? "border-ink bg-error" : "opacity-70";
          return (
            <label
              key={o.id}
              className={`flex min-h-11 items-start gap-3 rounded-sm border px-3 py-2.5 ${revealed ? "" : "cursor-pointer hover:bg-side"} ${
                state || (isPicked ? "border-accent bg-selected" : "border-line")
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.id}
                checked={isPicked}
                disabled={revealed}
                onChange={() => onPick(o.id)}
                className="mt-1 size-4 accent-accent"
              />
              <span>
                {o.text}
                {revealed && isAnswer ? <span className="font-semibold"> (correct answer)</span> : null}
                {revealed && isPicked && !isAnswer ? <span className="font-semibold"> (your answer)</span> : null}
              </span>
            </label>
          );
        })}
      </div>
      {revealed ? (
        <div className="mt-4 max-w-[70ch]" aria-live="polite">
          <p className="font-semibold">{correct ? "Correct." : `Not quite. The answer is: ${answerText}`}</p>
          <p className="mt-1">{q.explanation}</p>
        </div>
      ) : null}
    </fieldset>
  );
}

export function Quiz({ questions, subject, slug }: { questions: Q[]; subject: string; slug: string }) {
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<(string | null)[]>(() => questions.map(() => null));
  const [revealed, setRevealed] = useState(false);
  const [finished, setFinished] = useState(false);
  const best = recordOf(useProgress(), subject, slug).quiz?.best;
  const score = picks.filter((p, i) => p === questions[i].answerId).length;

  const restart = () => {
    setIndex(0);
    setPicks(questions.map(() => null));
    setRevealed(false);
    setFinished(false);
  };

  if (finished) {
    const passed = score >= QUIZ_PASS;
    return (
      <div aria-live="polite">
        <h2 className="text-lg font-semibold">
          You scored {score} of {questions.length}.
        </h2>
        <p className="mt-1">
          {passed
            ? "Passed. The quiz step is done."
            : `You need ${QUIZ_PASS} of ${questions.length} to pass. Read the explanations, then try again. Retakes are free.`}
        </p>
        {questions.some((q, i) => picks[i] !== q.answerId) ? (
          <>
            <h3 className="mt-5 font-semibold">Questions to look at again</h3>
            <ul className="mt-2 list-disc space-y-1 pl-6">
              {questions
                .filter((q, i) => picks[i] !== q.answerId)
                .map((q) => (
                  <li key={q.id}>
                    {q.topic}: {q.prompt}
                  </li>
                ))}
            </ul>
          </>
        ) : null}
        <Button className="mt-5" onClick={restart}>
          Take the quiz again
        </Button>
      </div>
    );
  }

  const q = questions[index];
  const last = index === questions.length - 1;
  return (
    <div>
      <p className="mb-4 text-muted">
        Five questions, one at a time. Pass with {QUIZ_PASS} of 5.
        {best !== undefined ? ` Your best so far: ${best} of 5.` : ""}
      </p>
      <QuizQuestion
        key={q.id}
        q={q}
        position={index + 1}
        total={questions.length}
        picked={picks[index]}
        revealed={revealed}
        onPick={(id) => setPicks((p) => p.map((v, i) => (i === index ? id : v)))}
      />
      <div className="mt-5">
        {!revealed ? (
          <Button variant="primary" disabled={!picks[index]} onClick={() => setRevealed(true)}>
            Check answer
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              if (last) {
                recordQuiz(subject, slug, score);
                setFinished(true);
              } else {
                setIndex(index + 1);
                setRevealed(false);
              }
            }}
          >
            {last ? "See my score" : "Next question"}
          </Button>
        )}
      </div>
    </div>
  );
}
