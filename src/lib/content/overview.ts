import "server-only";
import { sampleTimetable } from "@content/timetable.sample";
import type { OverviewSlot, OverviewSubject } from "@/components/overview-types";
import { hasPage, stepsFor, visibleSubjects } from ".";

export function overviewSubjects(): OverviewSubject[] {
  return visibleSubjects().map((s) => ({
    slug: s.slug,
    name: s.name,
    shortName: s.shortName,
    assessment: s.assessment,
    experiments: s.experiments.map((e) => ({
      subject: s.slug,
      slug: e.slug,
      number: e.number,
      title: e.title,
      shortTitle: e.shortTitle,
      steps: hasPage(s.slug, e.slug) ? stepsFor(s.slug, e.slug) : null,
    })),
  }));
}

/** Phase 1 reads the sample file. Phase 4 replaces this with the practical_slots table. */
export function timetable(): OverviewSlot[] {
  const visible = new Set<string>(visibleSubjects().map((s) => s.slug));
  return sampleTimetable.filter((s) => visible.has(s.subject));
}
