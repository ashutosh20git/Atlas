import Link from "next/link";
import type { ReactNode } from "react";
import { AuthSync } from "./AuthSync";
import { BottomNav } from "./BottomNav";
import { SideNav, type NavSubject } from "./SideNav";

export function AppShell({ subjects, children }: { subjects: NavSubject[]; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20 focus:bg-page focus:p-2">
        Skip to content
      </a>
      <SideNav subjects={subjects} />
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        {children}
        {/* The privacy notice must be reachable from every page. */}
        <footer className="mt-auto border-t border-line px-4 py-3 text-sm text-muted sm:px-6 lg:px-9">
          <Link href="/privacy" className="inline-flex min-h-11 min-w-11 items-center text-muted underline underline-offset-2">
            Privacy
          </Link>
        </footer>
      </div>
      <BottomNav />
      <AuthSync />
    </div>
  );
}

/** The page body under the top strip. */
export function Main({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="w-full max-w-[1120px] px-4 pt-6 pb-12 sm:px-6 lg:px-9 lg:pt-8">
      {children}
    </main>
  );
}

/** Shown for a moment while a page's content loads. */
export function PageLoading() {
  return (
    <>
      <div className="min-h-14 border-b border-line lg:min-h-[70px]" />
      <Main>
        <p className="text-muted" role="status">
          Loading the page.
        </p>
      </Main>
    </>
  );
}
