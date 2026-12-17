import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Main, PageLoading } from "@/components/AppShell";
import { TopBar } from "@/components/TopBar";
import { VivaDisclaimer } from "@/components/viva/VivaSession";
import { getExperiment, visibleSubjects } from "@/lib/content";
import { currentUser } from "@/lib/supabase/server";
import { fmtWhen, pastAttempts } from "@/lib/viva/history";
import { vivaReady } from "@/lib/viva/provider";

export const metadata: Metadata = { title: "Viva practice" };

export default function VivaIndex() {
  if (!vivaReady()) notFound(); // before streaming starts, so the status is a real 404
  return (
    <>
      <TopBar crumbs={[{ label: "Viva practice" }]} />
      <Main>
        <h1 className="text-title font-semibold">Viva practice</h1>
        <Suspense fallback={<PageLoading />}>
          <Body />
        </Suspense>
      </Main>
    </>
  );
}

async function Body() {
  const { user } = await currentUser();
  if (!user) redirect("/signin?next=/viva");
  const past = await pastAttempts(user.id);
  const title = (subject: string, slug: string) => getExperiment(subject, slug)?.meta.title ?? slug;
  return (
    <div className="max-w-[75ch]">
      <p className="mt-1">Pick an experiment. You answer three questions and one follow-up for each.</p>
      <VivaDisclaimer />
      {visibleSubjects().map((s) => (
        <section key={s.slug} aria-labelledby={`v-${s.slug}`} className="mt-8">
          <h2 id={`v-${s.slug}`} className="text-lg font-semibold">{s.name}</h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {s.experiments
              .filter((x) => getExperiment(s.slug, x.slug))
              .map((x) => (
                <li key={x.slug}>
                  <Link href={`/viva/${s.slug}/${x.slug}`} className="flex min-h-11 items-center py-2">
                    {s.shortName} {x.number}. {x.title}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <section aria-labelledby="v-past" className="mt-10">
        <h2 id="v-past" className="text-lg font-semibold">Your recent vivas</h2>
        {past.length ? (
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {past.map((p) => (
              <li key={p.id} className="py-3">
                <Link href={`/viva/${p.subject}/${p.slug}?attempt=${p.id}`}>{title(p.subject, p.slug)}</Link>
                <span className="block text-sm text-muted">
                  {fmtWhen(p.createdAt)}. {p.status === "finished" ? (p.score !== null ? `${p.score.toFixed(1)} out of 10.` : "Finished.") : "Not finished."}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">None yet.</p>
        )}
      </section>
    </div>
  );
}
