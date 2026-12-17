import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getViva } from "@/app/actions/viva";
import { Main, PageLoading } from "@/components/AppShell";
import { TopBar } from "@/components/TopBar";
import { StartViva } from "@/components/viva/StartViva";
import { VivaDisclaimer, VivaSession } from "@/components/viva/VivaSession";
import { getExperiment, getSubject } from "@/lib/content";
import { currentUser } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { fmtWhen, pastAttempts } from "@/lib/viva/history";
import { VIVA_LIMITS, vivaReady } from "@/lib/viva/provider";

export const metadata: Metadata = { title: "Practice viva", robots: { index: false } };

export default function VivaSessionPage({ params, searchParams }: PageProps<"/viva/[subject]/[slug]">) {
  if (!vivaReady()) notFound(); // before streaming starts, so the status is a real 404
  return (
    <Suspense fallback={<PageLoading />}>
      <Body params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ params, searchParams }: Pick<PageProps<"/viva/[subject]/[slug]">, "params" | "searchParams">) {
  const { subject, slug } = await params;
  const e = getExperiment(subject, slug);
  const s = getSubject(subject);
  if (!e || !s) notFound();
  const { user } = await currentUser();
  if (!user) redirect(`/signin?next=/viva/${subject}/${slug}`);

  const sp = await searchParams;
  const asked = typeof sp.attempt === "string" ? sp.attempt : null;
  let attemptId = asked;
  if (!attemptId) {
    const { data } = await adminClient()
      .from("viva_attempts")
      .select("id")
      .eq("user_id", user.id)
      .eq("subject", subject)
      .eq("experiment_slug", slug)
      .eq("status", "active")
      .maybeSingle();
    attemptId = data?.id ?? null;
  }
  const loaded = attemptId ? await getViva(attemptId) : null;
  const past = loaded?.ok ? [] : await pastAttempts(user.id, { subject, slug });

  return (
    <>
      <TopBar crumbs={[{ label: "Viva practice", href: "/viva" }, { label: `${s.shortName} ${e.meta.number}` }]} />
      <Main>
        <h1 className="text-title font-semibold">Practice viva: {e.meta.title}</h1>
        <p className="mt-1">
          <Link href={`/labs/${subject}/${slug}?tab=viva`}>Back to the experiment</Link>
        </p>
        <div className="mt-6">
          {loaded?.ok ? (
            <>
              <VivaSession initial={loaded.view} />
              {loaded.view.finished ? (
                <div className="mt-8">
                  <StartViva subject={subject} slug={slug} label="Start another practice viva" />
                </div>
              ) : null}
            </>
          ) : (
            <div className="max-w-[75ch]">
              <p>
                Three questions: one basic, one working and one application. After each answer you get one follow-up question. You can start {VIVA_LIMITS.perDay} practice vivas a day.
              </p>
              <div className="mt-2">
                <VivaDisclaimer />
              </div>
              <div className="mt-5">
                <StartViva subject={subject} slug={slug} />
              </div>
              {past.length ? (
                <section aria-labelledby="past" className="mt-10">
                  <h2 id="past" className="text-lg font-semibold">Your earlier vivas</h2>
                  <ul className="mt-2 divide-y divide-line border-y border-line">
                    {past.map((p) => (
                      <li key={p.id} className="py-3">
                        <Link href={`/viva/${subject}/${slug}?attempt=${p.id}`}>{fmtWhen(p.createdAt)}</Link>
                        <span className="text-muted">
                          {" "}
                          {p.status === "finished" ? (p.score !== null ? `${p.score.toFixed(1)} out of 10` : "finished") : "not finished"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          )}
        </div>
      </Main>
    </>
  );
}
