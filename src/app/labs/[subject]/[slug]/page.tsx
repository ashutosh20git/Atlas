import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Main, PageLoading } from "@/components/AppShell";
import { ExperimentTabs } from "@/components/ExperimentTabs";
import { ManualPanel } from "@/components/panels/ManualPanel";
import { PracticePanel } from "@/components/panels/PracticePanel";
import { ReferencesPanel } from "@/components/panels/ReferencesPanel";
import { VideoPanel } from "@/components/panels/VideoPanel";
import { VivaPanel } from "@/components/panels/VivaPanel";
import { Quiz } from "@/components/Quiz";
import { ReviewStatus } from "@/components/ReviewStatus";
import { TopBar } from "@/components/TopBar";
import { allExperimentParams, getExperiment, getSubject } from "@/lib/content";
import { benchFor } from "@/lib/sim/pege/benches";

export function generateStaticParams() {
  return allExperimentParams();
}

export async function generateMetadata({ params }: PageProps<"/labs/[subject]/[slug]">): Promise<Metadata> {
  const { subject, slug } = await params;
  const e = getExperiment(subject, slug);
  return { title: e ? `${e.meta.title} (${getSubject(subject)?.shortName} ${e.meta.number})` : "Not found" };
}

/** The static shell holds the layout; the page body waits for params inside Suspense. */
export default function ExperimentPage({ params }: PageProps<"/labs/[subject]/[slug]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <ExperimentContent params={params} />
    </Suspense>
  );
}

async function ExperimentContent({ params }: { params: PageProps<"/labs/[subject]/[slug]">["params"] }) {
  const { subject, slug } = await params;
  const e = getExperiment(subject, slug);
  const s = getSubject(subject);
  if (!e || !s) notFound();

  return (
    <>
      <TopBar crumbs={[{ label: s.name, href: `/labs/${s.slug}` }, { label: `Experiment ${e.meta.number}` }]} />
      <Main>
        <h1 className="text-title font-semibold">{e.meta.title}</h1>
        <p className="mt-1 text-muted">
          {e.meta.courseCode}, {e.meta.co}. {e.meta.tools}. <ReviewStatus review={e.meta.review} />
        </p>
        <div className="mt-6">
          <ExperimentTabs
            panels={{
              manual: <ManualPanel e={e} />,
              practice: benchFor(subject, slug) ? <PracticePanel subject={subject} slug={slug} /> : undefined,
              video: <VideoPanel e={e} />,
              quiz: <Quiz questions={e.quiz} subject={subject} slug={slug} />,
              viva: <VivaPanel e={e} />,
              references: <ReferencesPanel e={e} />,
            }}
          />
        </div>
      </Main>
    </>
  );
}
