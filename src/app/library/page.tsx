import type { Metadata } from "next";
import Link from "next/link";
import { Main } from "@/components/AppShell";
import { TopBar } from "@/components/TopBar";
import { libraryCourses } from "@content/library";

export const metadata: Metadata = { title: "Library" };

const ROMAN = ["I", "II", "III", "IV"];
const GROUPS = [
  { id: "core", title: "Core courses" },
  { id: "elective", title: "Program Elective II", note: "Each student takes one of these, with its lab." },
] as const;

export default function LibraryIndex() {
  return (
    <>
      <TopBar crumbs={[{ label: "Library" }]} />
      <Main>
        <h1 className="text-title font-semibold">Library</h1>
        <p className="mt-1 max-w-[70ch] text-muted">
          Every Semester 6 theory course, by syllabus module, with the official courses and books the syllabus names. Notes, slides and past papers appear once a reviewer checks them.
        </p>
        {GROUPS.map((g) => (
          <section key={g.id} aria-labelledby={`lib-${g.id}`} className="mt-8">
            <h2 id={`lib-${g.id}`} className="text-lg font-semibold">{g.title}</h2>
            {"note" in g ? <p className="mt-1 text-sm text-muted">{g.note}</p> : null}
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {libraryCourses
                .filter((c) => c.group === g.id)
                .map((c) => (
                  <li key={c.slug} className="py-3">
                    <Link href={`/library/${c.slug}`} className="inline-flex min-h-11 items-center font-semibold text-accent underline">
                      {c.name}
                    </Link>
                    <p className="max-w-[75ch] text-sm text-muted">
                      {c.code}. {c.modules.map((m) => `${ROMAN[m.number - 1]}. ${m.title}`).join("; ")}.
                    </p>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </Main>
    </>
  );
}
