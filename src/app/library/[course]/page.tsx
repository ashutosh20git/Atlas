import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main, PageLoading } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { ResourceList } from "@/components/ResourceList";
import { SuggestResource } from "@/components/SuggestResource";
import { TopBar } from "@/components/TopBar";
import { getLibraryCourse, libraryCourses } from "@content/library";
import { getApprovedResources, KIND_LABEL, type PublicResource } from "@/lib/data/public";

const ROMAN = ["I", "II", "III", "IV"];
const KINDS = Object.keys(KIND_LABEL) as PublicResource["kind"][];

export function generateStaticParams() {
  return libraryCourses.map((c) => ({ course: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/library/[course]">): Promise<Metadata> {
  const s = getLibraryCourse((await params).course);
  return { title: s ? `Library: ${s.name}` : "Not found" };
}

export default function LibraryPage({ params, searchParams }: PageProps<"/library/[course]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Library params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Library({ params, searchParams }: Pick<PageProps<"/library/[course]">, "params" | "searchParams">) {
  const { course } = await params;
  const s = getLibraryCourse(course);
  if (!s) notFound();
  const sp = await searchParams;
  const kind = KINDS.find((k) => k === sp.kind);
  const all = await getApprovedResources(course);
  const shown = kind ? all.filter((r) => r.kind === kind) : all;

  return (
    <>
      <TopBar crumbs={[{ label: "Library", href: "/library" }, { label: s.shortName }]} />
      <Main>
        <h1 className="text-title font-semibold">Library: {s.name}</h1>
        <p className="mt-1 max-w-[70ch] text-muted">
          {s.code}{s.group === "elective" ? ", Program Elective II" : ""}. Notes, slides, past papers and official links, by syllabus module. Everything here was checked by a reviewer.
        </p>

        <nav aria-label="Courses" className="mt-4 flex flex-wrap items-center gap-x-1 text-sm">
          <span className="mr-1 text-muted">Courses:</span>
          {libraryCourses.map((c) => (
            <Link
              key={c.slug}
              href={`/library/${c.slug}`}
              aria-current={c.slug === course ? "page" : undefined}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center px-2 ${c.slug === course ? "font-semibold text-ink no-underline" : "text-accent underline"}`}
            >
              {c.shortName}
            </Link>
          ))}
        </nav>

        <nav aria-label="Filter by type" className="mt-6 flex flex-wrap gap-2">
          {[undefined, ...KINDS].map((k) => (
            <Link
              key={k ?? "all"}
              href={k ? `/library/${course}?kind=${k}` : `/library/${course}`}
              aria-current={k === kind ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-sm border px-4 no-underline ${k === kind ? "border-accent bg-selected font-semibold text-ink" : "border-control text-ink"}`}
            >
              {k ? KIND_LABEL[k] : "All types"}
            </Link>
          ))}
        </nav>

        {shown.length === 0 ? (
          <div className="mt-6">
            <EmptyState title={kind ? `No checked ${KIND_LABEL[kind].toLowerCase()} yet` : "No checked resources yet"}>
              Reviewed notes, slides and papers will appear under their module. Until then, start with the courses and textbooks below.
            </EmptyState>
          </div>
        ) : null}

        {s.modules.map((m) => {
          const items = shown.filter((r) => r.module === m.number);
          return (
            <section key={m.number} aria-labelledby={`lib-m${m.number}`} className="mt-8">
              <h2 id={`lib-m${m.number}`} className="text-lg font-semibold">
                Module {ROMAN[m.number - 1]}: {m.title}
              </h2>
              <p className="mt-1 mb-3 max-w-[75ch] text-sm text-muted">{m.topics}</p>
              {items.length ? <ResourceList items={items} /> : shown.length ? <p className="text-muted">Nothing checked for this module yet.</p> : null}
            </section>
          );
        })}

        <section aria-labelledby="lib-official" className="mt-12">
          <h2 id="lib-official" className="text-lg font-semibold">Official courses and links from the syllabus</h2>
          <ul className="mt-2 space-y-2">
            {s.courses.map((c) => (
              <li key={c.href}>
                <a href={c.href} target="_blank" rel="noreferrer">
                  {c.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-lg font-semibold">Textbooks and reference books</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {s.textbooks.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">Use the library copies or your own. ATLAS does not host textbook scans.</p>
        </section>

        <SuggestResource course={course} />
      </Main>
    </>
  );
}
