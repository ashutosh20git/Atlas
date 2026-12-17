import { BatchPicker } from "@/components/BatchPicker";
import { ExperimentTable } from "@/components/ExperimentTable";
import { Main } from "@/components/AppShell";
import { NextPractical } from "@/components/NextPractical";
import { TopBar } from "@/components/TopBar";
import { overviewSubjects } from "@/lib/content/overview";
import { getSlots } from "@/lib/data/public";

export default async function OverviewPage() {
  const subjects = overviewSubjects();
  const slots = await getSlots();
  return (
    <>
      <TopBar crumbs={[]} />
      <Main>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-title font-semibold">Semester 6 practicals</h1>
          <BatchPicker />
        </div>
        <div className="mt-6">
          <NextPractical subjects={subjects} slots={slots} />
        </div>
        {subjects.map((s) => (
          <section key={s.slug} aria-labelledby={`h-${s.slug}`} className="mt-10">
            <h2 id={`h-${s.slug}`} className="mb-3 text-lg font-semibold">
              {s.name}
            </h2>
            <ExperimentTable subject={s} slots={slots} />
          </section>
        ))}
      </Main>
    </>
  );
}
