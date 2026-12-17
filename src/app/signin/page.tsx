import type { Metadata } from "next";
import { Suspense } from "react";
import { Main } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { SignInForm } from "@/components/SignInForm";
import { TopBar } from "@/components/TopBar";
import { safeNext } from "@/lib/safe-redirect";
import { accountsEnabled } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Sign in" };

async function Form({ searchParams }: { searchParams: PageProps<"/signin">["searchParams"] }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : "/");
  return (
    <>
      {sp.error === "link" ? (
        <p className="mb-5 max-w-md rounded-sm bg-error px-3 py-2" role="alert">
          That sign-in link has expired or was already used. Enter your email to get a new one.
        </p>
      ) : null}
      <SignInForm next={next} />
    </>
  );
}

export default function SignInPage({ searchParams }: PageProps<"/signin">) {
  return (
    <>
      <TopBar crumbs={[{ label: "Sign in" }]} />
      <Main>
        <h1 className="text-title font-semibold">Sign in</h1>
        <p className="mt-2 mb-6 max-w-[65ch] text-muted">
          Signing in saves your progress to your account so it follows you to other devices, and is needed for the AI viva. Everything
          else works without it.
        </p>
        {accountsEnabled ? (
          <Suspense fallback={null}>
            <Form searchParams={searchParams} />
          </Suspense>
        ) : (
          <EmptyState title="Accounts are not set up yet">Your progress is saved in this browser. You can use every page without signing in.</EmptyState>
        )}
      </Main>
    </>
  );
}
