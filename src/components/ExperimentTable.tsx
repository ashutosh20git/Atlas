"use client";
import Link from "next/link";
import { useBatch } from "@/lib/batch";
import { useNow } from "@/lib/clock";
import { recordOf, useProgress } from "@/lib/progress";
import { summarise } from "@/lib/progress-core";
import { formatShort, nextPractical } from "@/lib/schedule";
import { DataTable, td, th } from "./DataTable";
import type { OverviewSlot, OverviewSubject } from "./overview-types";

export function ExperimentTable({ subject, slots }: { subject: OverviewSubject; slots: OverviewSlot[] }) {
  const progress = useProgress();
  const batch = useBatch();
  const now = useNow();
  const loading = progress === undefined || batch === undefined;
  const next = batch && now ? nextPractical(slots, batch, now) : undefined;
  const dateOf = (slug: string) => {
    if (!batch) return undefined;
    const s = slots.find((x) => x.batch === batch && x.subject === subject.slug && x.experimentSlug === slug);
    return s ? { text: formatShort(s.startsAt), isNext: next === s } : undefined;
  };
  const prep = (steps: Parameters<typeof summarise>[0] | null, slug: string) => {
    if (!steps) return "No page yet";
    if (loading) return " ";
    const s = summarise(steps, recordOf(progress, subject.slug, slug));
    return s.doneCount === 0 ? "Not started" : s.doneCount === s.total ? "Done" : `${s.doneCount} of ${s.total} steps`;
  };
  const hasUnwritten = subject.experiments.some((e) => !e.steps);

  return (
    <div>
      {/* Wide screens: the full table. */}
      <div className="hidden md:block">
        <DataTable caption={`${subject.name} experiments, preparation and dates`}>
          <thead>
            <tr>
              <th scope="col" className={`${th} w-14`}>No.</th>
              <th scope="col" className={th}>Experiment</th>
              <th scope="col" className={`${th} xl:w-40`}>Preparation</th>
              <th scope="col" className={`${th} xl:w-28`}>Viva score</th>
              <th scope="col" className={`${th} xl:w-40`}>Date</th>
            </tr>
          </thead>
          <tbody>
            {subject.experiments.map((e) => {
              const d = dateOf(e.slug);
              return (
                <tr key={e.slug}>
                  <td className={`${td} text-muted`}>{e.number}</td>
                  <td className={td}>
                    {e.steps ? (
                      <Link href={`/labs/${subject.slug}/${e.slug}`} className="font-semibold underline-offset-2 hover:underline">
                        {e.title}
                      </Link>
                    ) : (
                      <span>{e.title}</span>
                    )}
                  </td>
                  <td className={`${td} whitespace-nowrap ${e.steps ? "" : "text-muted"}`}>{prep(e.steps, e.slug)}</td>
                  <td className={`${td} text-muted`}>
                    <span aria-label="No viva score yet">–</span>
                  </td>
                  <td className={`${td} whitespace-nowrap ${d?.isNext ? "font-semibold" : ""}`}>{d ? `${d.text}${d.isNext ? " (next)" : ""}` : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      </div>
      {/* Phones: number, title, date. */}
      <ol className="border-t border-line md:hidden">
        {subject.experiments.map((e) => {
          const d = dateOf(e.slug);
          const body = (
            <>
              <span className="w-7 shrink-0 text-muted">{e.number}</span>
              <span className="min-w-0 flex-1">
                <span className={`block ${e.steps ? "font-semibold text-accent" : "text-ink"}`}>{e.shortTitle}</span>
                <span className="block text-sm text-muted">{prep(e.steps, e.slug)}</span>
              </span>
              <span className={`shrink-0 text-sm whitespace-nowrap ${d?.isNext ? "font-semibold" : "text-muted"}`}>{d ? d.text.replace(/^\w+ /, "") : ""}</span>
            </>
          );
          return (
            <li key={e.slug} className="border-b border-line">
              {e.steps ? (
                <Link href={`/labs/${subject.slug}/${e.slug}`} className="flex min-h-14 items-center gap-3 py-3 no-underline">
                  {body}
                </Link>
              ) : (
                <div className="flex min-h-14 items-center gap-3 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm text-muted">
        {subject.assessment} {slots.length && slots.every((s) => s.isSample) ? "Dates come from a sample timetable, not the real one." : ""}{" "}
        {hasUnwritten ? "Experiments without a link do not have an ATLAS page yet." : ""} Progress is saved in this browser only.
      </p>
    </div>
  );
}
