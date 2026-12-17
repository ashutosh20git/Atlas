import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Main } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { TopBar } from "@/components/TopBar";
import { searchIndex } from "@/lib/data/search-index";
import { clientKey, limits } from "@/lib/limits";
import { MAX_QUERY, search } from "@/lib/search";

export const metadata: Metadata = { title: "Search" };

const KIND = { experiment: "Experiment", topic: "Syllabus topic", resource: "Library" } as const;

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <>
      <TopBar crumbs={[{ label: "Search" }]} />
      <Main>
        <h1 className="text-title font-semibold">Search</h1>
        <Suspense fallback={<p className="mt-4 text-muted" role="status">Searching.</p>}>
          <Results searchParams={searchParams} />
        </Suspense>
      </Main>
    </>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").slice(0, MAX_QUERY);
  let allowed = true;
  if (q) {
    await connection(); // the limiter reads the clock, so this part runs per request
    allowed = limits.search.check(await clientKey());
  }
  const results = q && allowed ? search(await searchIndex(), q) : [];
  return (
    <>
      <form action="/search" role="search" className="mt-4 flex max-w-xl gap-2">
        <label htmlFor="search-q" className="sr-only">Search experiments, topics and resources</label>
        <input id="search-q" name="q" type="search" defaultValue={q} maxLength={MAX_QUERY} placeholder="For example: syndrome, Viterbi, entropy" className="block min-h-11 w-full rounded-sm border border-control px-3" />
        <button type="submit" className="min-h-11 rounded-sm border border-control px-4">Search</button>
      </form>
      <div className="mt-6" aria-live="polite">
        {!q ? (
          <p className="text-muted">Search experiments, syllabus topics and checked library resources.</p>
        ) : !allowed ? (
          <EmptyState title="Too many searches">Wait a minute, then try again.</EmptyState>
        ) : results.length === 0 ? (
          <EmptyState title={`Nothing found for "${q}"`}>Try one keyword, such as a code name or a formula term. Words must be at least two letters.</EmptyState>
        ) : (
          <>
            <p className="mb-3 text-muted">{results.length === 1 ? "1 result" : `${results.length} results`} for &ldquo;{q}&rdquo;</p>
            <ul className="divide-y divide-line border-y border-line">
              {results.map((r) => (
                <li key={`${r.kind}${r.href}${r.title}`} className="py-3">
                  <Link href={r.href} className="font-semibold">{r.title}</Link>
                  <span className="block text-sm text-muted">{KIND[r.kind]}</span>
                  {r.detail ? <span className="mt-1 block max-w-[75ch]">{r.detail}</span> : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
