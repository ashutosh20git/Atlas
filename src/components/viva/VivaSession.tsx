"use client";
import { useId, useState, useTransition } from "react";
import { answerViva, reportMark, retryMarking, type VivaResult } from "@/app/actions/viva";
import { MAX_ANSWER } from "@/lib/viva/core";
import type { VivaTurnView, VivaView } from "@/lib/viva/store";
import { Button } from "../Button";

const LEVEL = { basic: "Basic", working: "Working", application: "Application" } as const;

export function VivaDisclaimer() {
  return <p className="text-muted">Marked by AI for practice. It does not count towards your marks.</p>;
}

export function VivaSession({ initial }: { initial: VivaView }) {
  const [view, setView] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const current = view.turns.find((t) => t.followUpAnswer === null);

  const apply = (p: Promise<VivaResult>) =>
    start(async () => {
      const r = await p;
      if (r.ok) {
        setView(r.view);
        setError(null);
      } else setError(r.message);
    });

  return (
    <div className="max-w-[75ch]">
      <VivaDisclaimer />
      <ol className="mt-6 space-y-10">
        {view.turns.map((t) => (
          <Turn
            key={t.turnId}
            t={t}
            active={t === current}
            pending={pending}
            showScores={view.showScores}
            onSend={(text) => apply(answerViva(view.attemptId, t.position, text))}
            onRetry={() => apply(retryMarking(view.attemptId, t.position))}
          />
        ))}
      </ol>
      {error ? (
        <p role="alert" className="mt-4 rounded-sm bg-error px-3 py-2">
          {error}
        </p>
      ) : null}
      {view.summary ? (
        <section aria-labelledby="viva-result" className="mt-10 border-t border-line pt-6">
          <h2 id="viva-result" className="text-lg font-semibold">Result</h2>
          {view.summary.score !== null ? (
            <p className="mt-2 text-lg">
              Score: <span className="font-semibold">{view.summary.score.toFixed(1)} out of 10</span>, the average of the three questions.
            </p>
          ) : (
            <p className="mt-2">All three questions are done. Scores are switched off while the AI marking is being checked, so you get feedback only.</p>
          )}
          <p className="mt-3">
            <span className="font-semibold">Weakest point:</span> {view.summary.weakest}
          </p>
          <p className="mt-2">
            <span className="font-semibold">Read next:</span> <a href={view.summary.readNext.href}>{view.summary.readNext.label}</a>
          </p>
        </section>
      ) : null}
    </div>
  );
}

function Turn({
  t,
  active,
  pending,
  showScores,
  onSend,
  onRetry,
}: {
  t: VivaTurnView;
  active: boolean;
  pending: boolean;
  showScores: boolean;
  onSend: (text: string) => void;
  onRetry: () => void;
}) {
  const locked = !active && t.answer === null;
  return (
    <li aria-labelledby={`q-${t.position}`}>
      <h2 id={`q-${t.position}`} className="text-lg font-semibold">
        Question {t.position} of 3 <span className="font-normal text-muted">({LEVEL[t.level]})</span>
      </h2>
      {locked ? (
        <p className="mt-1 text-muted">Opens after question {t.position - 1}.</p>
      ) : (
        <>
          <p className="mt-2">{t.prompt}</p>
          {t.answer === null ? (
            <AnswerBox label="Your answer" pending={pending} onSend={onSend} />
          ) : (
            <Said label="You said" text={t.answer} />
          )}
          {t.followUp ? (
            <>
              <p className="mt-4 font-semibold">Follow-up</p>
              <p className="mt-1">{t.followUp}</p>
              {t.followUpAnswer === null ? (
                <AnswerBox label="Your answer to the follow-up" pending={pending} onSend={onSend} />
              ) : (
                <Said label="You said" text={t.followUpAnswer} />
              )}
            </>
          ) : null}
          {t.unmarked ? (
            <div className="mt-4 rounded-sm border border-line px-4 py-3" role="status">
              <p className="font-semibold">We couldn&rsquo;t mark this answer</p>
              <p className="mt-1 text-muted">Your answers are saved. Try marking again; it does not use another attempt.</p>
              <Button className="mt-3" onClick={onRetry} disabled={pending}>
                {pending ? "Marking" : "Try marking again"}
              </Button>
            </div>
          ) : null}
          {t.feedback ? <Feedback t={t} showScores={showScores} /> : null}
        </>
      )}
    </li>
  );
}

function Said({ label, text }: { label: string; text: string }) {
  return (
    <div className="mt-3 border-l-2 border-line pl-3">
      <p className="text-sm text-muted">{label}</p>
      <p className="whitespace-pre-wrap">{text}</p>
    </div>
  );
}

function AnswerBox({ label, pending, onSend }: { label: string; pending: boolean; onSend: (text: string) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const left = MAX_ANSWER - text.length;
  return (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSend(text);
      }}
    >
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted">
        Write as you would say it. Simple English is fine. {left.toLocaleString("en-IN")} characters left.
      </p>
      <textarea
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX_ANSWER}
        rows={5}
        required
        aria-describedby={`${id}-hint`}
        className="mt-1 block w-full rounded-sm border border-control p-3"
      />
      <Button type="submit" variant="primary" className="mt-3" disabled={pending || !text.trim()}>
        {pending ? "Reading your answer" : "Send answer"}
      </Button>
    </form>
  );
}

function Feedback({ t, showScores }: { t: VivaTurnView; showScores: boolean }) {
  const [reported, setReported] = useState(t.reported);
  const [busy, start] = useTransition();
  const f = t.feedback!;
  return (
    <div className="mt-4 rounded-sm border border-line px-4 py-3">
      <p className="font-semibold">Feedback</p>
      {showScores && f.marks ? (
        <p className="mt-1">
          {f.marks.total} out of 10: concept {f.marks.concept} of 5, follow-up {f.marks.followUp} of 3, technical terms {f.marks.terms} of 2.
        </p>
      ) : null}
      {f.strong ? (
        <p className="mt-1">
          <span className="font-semibold">Right:</span> {f.strong}
        </p>
      ) : null}
      {f.missing ? (
        <p className="mt-1">
          <span className="font-semibold">Missing:</span> {f.missing}
        </p>
      ) : null}
      <p className="mt-2 text-sm" aria-live="polite">
        {reported ? (
          "Reported. A reviewer will look at this mark."
        ) : (
          <button
            type="button"
            className="min-h-11 text-accent underline underline-offset-2"
            disabled={busy}
            onClick={() => start(async () => setReported((await reportMark(t.turnId)).ok))}
          >
            Report a wrong mark
          </button>
        )}
      </p>
    </div>
  );
}
