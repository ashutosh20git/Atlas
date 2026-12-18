import "server-only";
import { getExperiment, visibleSubjects } from "@/lib/content";
import { libraryCourses } from "@content/library";
import { buildIndex, type SearchEntry } from "@/lib/search";
import { getApprovedResources, KIND_LABEL } from "./public";

const ROMAN = ["I", "II", "III", "IV"];

/** Experiments and syllabus topics come from the repo; resources from the database. */
export async function searchIndex() {
  const entries: SearchEntry[] = [];
  for (const s of visibleSubjects()) {
    for (const x of s.experiments) {
      const e = getExperiment(s.slug, x.slug);
      if (!e) continue;
      entries.push({
        kind: "experiment",
        title: `${s.shortName} ${x.number}. ${x.title}`,
        href: `/labs/${s.slug}/${x.slug}`,
        detail: e.aim,
        text: [e.aim, e.meta.formulae.join(" "), e.quiz.map((q) => `${q.topic} ${q.prompt}`).join(" "), e.viva.map((v) => v.prompt).join(" ")].join(" "),
      });
    }
  }
  // Topics and resources for every library course. Courses with lab pages link to the lab's
  // module list; the others to the library page's module heading.
  const labs = new Set<string>(visibleSubjects().map((s) => s.slug));
  for (const c of libraryCourses) {
    for (const m of c.modules) {
      entries.push({
        kind: "topic",
        title: `${c.shortName} Module ${ROMAN[m.number - 1]}: ${m.title}`,
        href: labs.has(c.slug) ? `/labs/${c.slug}#module-${m.number}` : `/library/${c.slug}#lib-m${m.number}`,
        detail: m.topics,
        text: m.topics,
      });
    }
    for (const r of await getApprovedResources(c.slug)) {
      entries.push({
        kind: "resource",
        title: r.title,
        href: `/library/${c.slug}`,
        detail: `${KIND_LABEL[r.kind]}, ${c.shortName} Module ${ROMAN[r.module - 1]}. ${r.source_label}.`,
        text: `${KIND_LABEL[r.kind]} ${r.source_label}`,
      });
    }
  }
  return buildIndex(entries);
}
