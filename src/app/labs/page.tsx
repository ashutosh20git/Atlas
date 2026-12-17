import Link from "next/link";
import type { Metadata } from "next";
import { Main } from "@/components/AppShell";
import { TopBar } from "@/components/TopBar";
import { visibleSubjects } from "@/lib/content";

export const metadata: Metadata = { title: "Labs" };

export default function LabsPage() {
  const subjects = visibleSubjects();
  return (
    <>
      <TopBar crumbs={[{ label: "Labs" }]} />
      <Main>
        <h1 className="text-title font-semibold">Labs</h1>
        <ul className="mt-6 border-t border-line">
          {subjects.map((s) => (
            <li key={s.slug} className="border-b border-line">
              <Link href={`/labs/${s.slug}`} className="block py-4 no-underline">
                <span className="block text-lg font-semibold">{s.name}</span>
                <span className="block text-muted">
                  {s.menuSubtitle}. {s.courseCode}. {s.assessment}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Main>
    </>
  );
}
