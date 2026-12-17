import type { ReactNode } from "react";

/** Frame for every simulator: the task, the controls and figure, and a text summary for screen readers. */
export function SimFrame({ task, children, summary }: { task: ReactNode; children: ReactNode; summary: string }) {
  return (
    <section aria-labelledby="simulation" className="mt-10">
      <h2 id="simulation" className="text-lg font-semibold">
        Simulation
      </h2>
      <div className="mt-2 mb-4 max-w-[70ch]">{task}</div>
      {children}
      <p className="sr-only" aria-live="polite">
        {summary}
      </p>
    </section>
  );
}
