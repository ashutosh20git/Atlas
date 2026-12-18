import Link from "next/link";
import { site } from "@/config/site";
import { AccountLink } from "./AccountLink";
import { Today } from "./Today";

export type Crumb = { label: string; href?: string };

/** Desktop: breadcrumb. Phone: ATLAS on the left, breadcrumb under it, today's date on the right. */
export function TopBar({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <header className="flex min-h-14 items-start justify-between gap-4 border-b border-line px-4 py-2 sm:px-6 lg:min-h-[70px] lg:items-center lg:px-9">
      <div className="min-w-0">
        <Link href="/" className="flex min-h-11 items-center text-lg font-semibold text-ink no-underline lg:hidden">
          {site.name}
        </Link>
        {crumbs.length > 0 ? (
          <nav aria-label="Breadcrumb" className="text-sm text-muted">
            <ol className="flex flex-wrap gap-x-1">
              {crumbs.map((c, i) => (
                <li key={`${c.label}-${i}`} className="whitespace-nowrap">
                  {c.href ? (
                    <Link href={c.href} className="text-muted underline-offset-2 hover:underline">
                      {c.label}
                    </Link>
                  ) : (
                    <span aria-current="page">{c.label}</span>
                  )}
                  {i < crumbs.length - 1 ? <span aria-hidden="true"> /</span> : null}
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
      </div>
      <div className="flex min-h-11 shrink-0 items-center gap-4">
        {site.features.search ? (
          <>
            <form action="/search" role="search" className="hidden md:block">
              <label htmlFor="top-search" className="sr-only">Search ATLAS</label>
              <input id="top-search" name="q" type="search" placeholder="Search" maxLength={100} className="block min-h-11 w-48 rounded-sm border border-control px-3 lg:w-56" />
            </form>
            <Link href="/search" className="inline-flex min-h-11 items-center md:hidden">Search</Link>
          </>
        ) : null}
        <Today />
        <AccountLink />
      </div>
    </header>
  );
}
