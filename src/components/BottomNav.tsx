"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { mainNav } from "./nav-items";

function Items({ path }: { path: string | null }) {
  const items = [
    mainNav()[0],
    { href: "/labs", label: "Labs", match: (p: string) => p.startsWith("/labs") },
    ...mainNav()
      .slice(1)
      .map((n) => ({ ...n, label: n.label === "Viva practice" ? "Viva" : n.label })),
  ];
  return (
    <ul className="flex">
      {items.map((n) => {
        const current = path !== null && n.match(path);
        return (
          <li key={n.href} className="flex-1">
            <Link
              href={n.href}
              aria-current={current ? "page" : undefined}
              className={`flex min-h-14 items-center justify-center border-t-[3px] no-underline ${
                current ? "border-accent font-semibold text-accent" : "border-transparent text-muted"
              }`}
            >
              {n.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function CurrentItems() {
  return <Items path={usePathname()} />;
}

export function BottomNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] lg:hidden">
      <Suspense fallback={<Items path={null} />}>
        <CurrentItems />
      </Suspense>
    </nav>
  );
}
