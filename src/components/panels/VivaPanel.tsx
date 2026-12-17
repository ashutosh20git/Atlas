import { vivaReady } from "@/lib/viva/provider";
import { ButtonLink } from "../Button";
import type { Experiment } from "@/lib/content";
import type { VivaQuestion } from "@/lib/content/schema";

const LEVELS: { id: VivaQuestion["level"]; name: string; hint: string }[] = [
  { id: "basic", name: "Basic", hint: "definitions you should say in one or two sentences" },
  { id: "working", name: "Working", hint: "explaining how the method works" },
  { id: "application", name: "Application", hint: "using the idea outside this experiment" },
];

export function VivaPanel({ e }: { e: Experiment }) {
  return (
    <div className="max-w-[75ch]">
      <h2 className="text-lg font-semibold">What to expect</h2>
      <p className="mt-2">
        A practice viva asks three questions: one basic, one working and one application. After each answer you get one follow-up
        question based on what you wrote. Each question is marked out of 10: concept 5, follow-up 3, technical terms 2.
      </p>
      <p className="mt-2 text-muted">Marked by AI for practice. It does not count towards your marks.</p>

      {vivaReady() ? (
        <div className="mt-5">
          <ButtonLink variant="primary" href={`/viva/${e.meta.subject}/${e.meta.slug}`}>
            Start a practice viva
          </ButtonLink>
          <p className="mt-2 text-muted">You need to be signed in. Your answers are kept for 180 days, then only the marks are kept.</p>
        </div>
      ) : (
        <div className="mt-5 rounded-sm border border-line px-4 py-4">
          <p className="font-semibold">AI viva practice is switched off</p>
          <p className="mt-1 text-muted">
            No AI marking service is connected to ATLAS yet, so a marked viva cannot start. Practise with the questions below: say each
            answer out loud, then open it to check the points an examiner listens for.
          </p>
        </div>
      )}

      <h2 className="mt-8 text-lg font-semibold">Practise on your own</h2>
      {LEVELS.map((l) => {
        const qs = e.viva.filter((q) => q.level === l.id);
        return (
          <section key={l.id} aria-labelledby={`viva-${l.id}`} className="mt-5">
            <h3 id={`viva-${l.id}`} className="font-semibold">
              {l.name} <span className="font-normal text-muted">({qs.length} questions, {l.hint})</span>
            </h3>
            <ul className="mt-2 border-t border-line">
              {qs.map((q) => (
                <li key={q.id} className="border-b border-line">
                  <details className="group">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                      <span aria-hidden="true" className="w-4 shrink-0 text-muted group-open:rotate-90">
                        ›
                      </span>
                      <span>{q.prompt}</span>
                    </summary>
                    <div className="pb-4 pl-7">
                      <p className="text-sm font-semibold text-muted">Points an examiner listens for</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {q.expectedPoints.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                      {q.commonMistakes.length ? (
                        <>
                          <p className="mt-3 text-sm font-semibold text-muted">Common mistakes</p>
                          <ul className="mt-1 list-disc space-y-1 pl-5">
                            {q.commonMistakes.map((p) => (
                              <li key={p}>{p}</li>
                            ))}
                          </ul>
                        </>
                      ) : null}
                      <p className="mt-3 text-sm font-semibold text-muted">Likely follow-ups</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {q.followUps.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                      <p className="mt-3">
                        <a href={q.readNext.href}>Read next: {q.readNext.label}</a>
                      </p>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
