import type { Experiment } from "@/lib/content";
import { CodeBlanks } from "../CodeBlanks";
import { Formula } from "../Formula";
import { MarkStepButton } from "../MarkStepButton";
import { simulators } from "../simulators";

export function ManualPanel({ e }: { e: Experiment }) {
  const { subject, slug } = e.meta;
  const Sim = simulators[`${subject}/${slug}`];
  const { Manual } = e;
  return (
    <div>
      <div className="grid gap-8 md:grid-cols-2">
        <section aria-labelledby="aim">
          <h2 id="aim" className="text-lg font-semibold">Aim</h2>
          <p className="mt-2 max-w-[60ch]">{e.aim}</p>
        </section>
        <section aria-labelledby="formulae">
          <h2 id="formulae" className="text-lg font-semibold">Formulae</h2>
          <div className="mt-2">
            <Formula lines={e.meta.formulae} />
          </div>
        </section>
      </div>

      {Sim && e.meta.hasSimulation ? <Sim subject={subject} slug={slug} /> : null}

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {e.program ? (
          <section aria-labelledby="program" className="min-w-0">
            <h2 id="program" className="text-lg font-semibold">Program (complete the blanks)</h2>
            <p className="mt-1 mb-3 text-sm text-muted">Runs in Octave or MATLAB with no extra packages.</p>
            <CodeBlanks program={e.program} filename={`${slug.replace(/-/g, "_")}.m`} />
          </section>
        ) : null}
        <section aria-labelledby="common-errors">
          <h2 id="common-errors" className="text-lg font-semibold">Common errors</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5">
            {e.commonErrors.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-2">
        <Manual />
      </div>

      {!e.meta.hasSimulation ? (
        <div className="mt-6">
          <MarkStepButton subject={subject} slug={slug} step="manual" label="Mark the manual as read" doneText="Manual marked as read." />
        </div>
      ) : null}
    </div>
  );
}
