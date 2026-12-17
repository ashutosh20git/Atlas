import { site } from "@/config/site";
import type { Experiment } from "@/lib/content";
import { EmptyState } from "../EmptyState";

export function ReferencesPanel({ e }: { e: Experiment }) {
  const books = e.meta.references.filter((r) => r.kind === "textbook");
  const links = e.meta.references.filter((r) => r.kind !== "textbook");
  return (
    <div className="max-w-[75ch]">
      <h2 className="text-lg font-semibold">Module notes, slides and past papers</h2>
      <div className="mt-3">
        <EmptyState title="None checked for this experiment yet">
          Notes, slides and SPPU past papers mapped to Module {e.meta.modules.map((m) => ["I", "II", "III", "IV"][m - 1]).join(", ")} will
          be listed here once a reviewer has checked them.
        </EmptyState>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Textbooks</h2>
      <ul className="mt-2 space-y-3">
        {books.map((b) => (
          <li key={b.label}>
            <span className="font-semibold">{b.label}</span>
            {b.detail ? <span className="block text-muted">{b.detail}</span> : null}
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-lg font-semibold">Official links</h2>
      <ul className="mt-2 space-y-3">
        {links.map((l) => (
          <li key={l.label}>
            {l.href ? (
              <a href={l.href} target="_blank" rel="noreferrer">
                {l.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              <span className="font-semibold">{l.label}</span>
            )}
            {l.detail ? <span className="block text-muted">{l.detail}</span> : null}
          </li>
        ))}
        {site.syllabusUrl ? (
          <li>
            <a href={site.syllabusUrl} target="_blank" rel="noreferrer">
              PICT syllabus, TY B.Tech E&TC, {site.academicYear}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
