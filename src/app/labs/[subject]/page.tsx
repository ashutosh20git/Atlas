import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Main, PageLoading } from "@/components/AppShell";
import { ExperimentTable } from "@/components/ExperimentTable";
import { TopBar } from "@/components/TopBar";
import { getSubject, visibleSubjects } from "@/lib/content";
import { overviewSubjects } from "@/lib/content/overview";
import { getSlots } from "@/lib/data/public";

export function generateStaticParams() {
  return visibleSubjects().map((s) => ({ subject: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/labs/[subject]">): Promise<Metadata> {
  const s = getSubject((await params).subject);
  return { title: s?.name ?? "Not found" };
}

export default function SubjectPage({ params }: PageProps<"/labs/[subject]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SubjectContent params={params} />
    </Suspense>
  );
}

async function SubjectContent({ params }: { params: PageProps<"/labs/[subject]">["params"] }) {
  const { subject } = await params;
  const s = getSubject(subject);
  const view = overviewSubjects().find((x) => x.slug === subject);
  if (!s || !view) notFound();
  return (
    <>
      <TopBar crumbs={[{ label: "Labs", href: "/labs" }, { label: s.name }]} />
      <Main>
        <h1 className="text-title font-semibold">{s.name}</h1>
        <p className="mt-1 text-muted">
          {s.theory.name}. Lab course {s.courseCode}, theory course {s.theory.code}.{s.tools ? ` Tools: ${s.tools}.` : ""}
        </p>
        <div className="mt-6">
          <ExperimentTable subject={view} slots={await getSlots()} />
        </div>
        <h2 className="mt-10 mb-3 text-lg font-semibold">Syllabus modules</h2>
        <dl className="max-w-[75ch] space-y-3">
          {s.modules.map((m) => (
            <div key={m.number}>
              <dt id={`module-${m.number}`} className="scroll-mt-20 font-semibold">
                Module {["I", "II", "III", "IV"][m.number - 1]}: {m.title}
              </dt>
              <dd className="text-muted">{m.topics}</dd>
            </div>
          ))}
        </dl>
      </Main>
    </>
  );
}
