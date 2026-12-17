import "server-only";
import type { OverviewSubject } from "@/components/overview-types";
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
