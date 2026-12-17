"use client";
import { useBatch } from "@/lib/batch";
import { useNow } from "@/lib/clock";
import { recordOf, useProgress } from "@/lib/progress";
import { summarise, stepLabel, type Step } from "@/lib/progress-core";
import { formatLong, nextPractical } from "@/lib/schedule";
import { ButtonLink } from "./Button";
import type { OverviewExperiment, OverviewSlot, OverviewSubject } from "./overview-types";

function listWords(words: string[]) {
  return words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export function NextPractical({ subjects, slots }: { subjects: OverviewSubject[]; slots: OverviewSlot[] }) {
  const batch = useBatch();
  const now = useNow();
  const progress = useProgress();
  const ready = batch !== undefined && now !== null && progress !== undefined;

  const all = subjects.flatMap((s) => s.experiments.map((e) => ({ ...e, subjectName: s.shortName })));
  const withPage = all.filter((e): e is OverviewExperiment & { subjectName: string; steps: Step[] } => e.steps !== null);
  const slot = ready && batch ? nextPractical(slots, batch, now) : undefined;
  const slotExp = slot ? all.find((e) => e.subject === slot.subject && e.slug === slot.experimentSlug) : undefined;

  // Prefer the next practical. If it has no page yet, or there is no timetable, show the
  // first unfinished experiment that has a page, without a date.
  const target =
    (slotExp && slotExp.steps ? withPage.find((e) => e.slug === slotExp.slug && e.subject === slotExp.subject) : undefined) ??
    withPage.find((e) => summarise(e.steps, recordOf(progress, e.subject, e.slug)).next !== null) ??
    withPage[0];

  if (!ready || !target) {
    return <section aria-label="Next practical" className="min-h-[124px] rounded-sm border border-line" />;
  }

  const s = summarise(target.steps, recordOf(progress, target.subject, target.slug));
  const dated = slotExp && slot && slotExp.slug === target.slug && slotExp.subject === target.subject;

  return (
    <section aria-labelledby="next-heading" className="flex flex-col gap-4 rounded-sm border border-line px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <p className="text-sm text-muted">
          {dated
            ? `Next practical: ${formatLong(slot.startsAt)}, batch ${slot.batch}${slot.isSample ? " (sample timetable)" : ""}`
            : slotExp && slot
              ? `Next practical: ${formatLong(slot.startsAt)}, ${slotExp.subjectName} ${slotExp.number}. ${slotExp.title}. ATLAS has no page for it yet, so here is your first unfinished one.`
              : batch
                ? "No practical left in the timetable for your batch. Here is your first unfinished experiment."
                : "Choose your batch to see your next practical. Here is your first unfinished experiment."}
        </p>
        <h2 id="next-heading" className="mt-1 text-lg font-semibold">
          {target.subjectName} {target.number}. {target.title}
        </h2>
      </div>
      <div className="md:text-right">
        <p className="font-semibold">
          {s.doneCount} of {s.total} steps done
        </p>
        <p className="text-sm text-muted">{s.left.length ? `Left: ${listWords(s.left.map((x) => stepLabel[x]))}.` : "All steps done."}</p>
      </div>
      <ButtonLink variant="primary" href={`/labs/${target.subject}/${target.slug}?tab=${s.next ?? "quiz"}`} className="w-full md:w-auto">
        {s.next ? `Continue with the ${stepLabel[s.next]}` : "Revise this experiment"}
      </ButtonLink>
    </section>
  );
}
