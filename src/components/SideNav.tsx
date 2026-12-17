"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/config/site";
import { mainNav } from "./nav-items";

export type NavSubject = { slug: string; name: string; subtitle: string };

const item = "block rounded-sm px-3 py-2.5 text-ink no-underline hover:bg-selected/60";

function Links({ subjects, path }: { subjects: NavSubject[]; path: string | null }) {
  return (
    <>
      <ul className="space-y-1">
        {mainNav().map((n) => {
          const current = path !== null && n.match(path);
          return (
            <li key={n.href}>
              <Link href={n.href} aria-current={current ? "page" : undefined} className={`${item} ${current ? "bg-selected font-semibold" : ""}`}>
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <h2 className="mt-7 mb-2 px-3 text-sm font-semibold text-muted">Subjects</h2>
      <ul className="space-y-1">
        {subjects.map((s) => {
          const current = path !== null && path.startsWith(`/labs/${s.slug}`);
          return (
            <li key={s.slug}>
              <Link href={`/labs/${s.slug}`} aria-current={current ? "page" : undefined} className={`${item} ${current ? "bg-selected" : ""}`}>
                <span className={`block ${current ? "font-semibold" : ""}`}>{s.name}</span>
                <span className="block text-sm text-muted">{s.subtitle}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function CurrentLinks({ subjects }: { subjects: NavSubject[] }) {
  return <Links subjects={subjects} path={usePathname()} />;
}

export function SideNav({ subjects }: { subjects: NavSubject[] }) {
  return (
    <nav aria-label="Main" className="sticky top-0 hidden h-dvh w-[236px] shrink-0 overflow-y-auto border-r border-line bg-side px-4 py-5 lg:block">
      <Link href="/" className="block px-3 text-ink no-underline">
        <span className="block text-lg font-semibold">{site.name}</span>
        <span className="block text-sm text-muted">{site.tagline}</span>
      </Link>
      <div className="mt-6">
        <Suspense fallback={<Links subjects={subjects} path={null} />}>
          <CurrentLinks subjects={subjects} />
        </Suspense>
      </div>
    </nav>
  );
}
