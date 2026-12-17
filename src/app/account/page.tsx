import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/AppShell";
import { BatchPicker } from "@/components/BatchPicker";
import { buttonClass } from "@/components/Button";
import { DeleteAccountForm } from "@/components/DeleteAccountForm";
import { EmptyState } from "@/components/EmptyState";
import { TopBar } from "@/components/TopBar";
import { accountsEnabled } from "@/lib/supabase/env";
import { currentUserWithRole, isStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Account" };

async function AccountBody() {
  const { user, role } = await currentUserWithRole();
  if (!user) redirect("/signin?next=/account");
  return (
    <div className="max-w-[70ch]">
      <p className="mt-2 text-muted">Signed in as {user.email}.</p>
      {isStaff(role) ? (
        <p className="mt-2">
          You are {role === "admin" ? "an admin" : "a reviewer"}. <a href="/admin">Open the admin page</a>.
        </p>
      ) : null}
      <h2 className="mt-8 text-lg font-semibold">Batch</h2>
      <p className="mt-1 mb-3 text-muted">Your batch decides which practical dates you see.</p>
      <BatchPicker />
      <h2 className="mt-8 text-lg font-semibold">Export my data</h2>
      <p className="mt-1 mb-3 text-muted">Download everything ATLAS stores about you as a JSON file: profile, progress, viva answers and submissions.</p>
      <a href="/api/account/export" className={`${buttonClass("secondary")} no-underline`} download>
        Download my data
      </a>
      <h2 className="mt-8 text-lg font-semibold">Sign out</h2>
      <form action="/auth/signout" method="post" className="mt-3">
        <button type="submit" className={buttonClass("secondary")}>
          Sign out
        </button>
      </form>
      <h2 className="mt-8 text-lg font-semibold">Delete my account</h2>
      <p className="mt-1 mb-3">This removes your account, progress, viva answers and scores straight away. It cannot be undone.</p>
      <DeleteAccountForm />
    </div>
  );
}

export default function AccountPage() {
  return (
    <>
      <TopBar crumbs={[{ label: "Account" }]} />
      <Main>
        <h1 className="text-title font-semibold">Account</h1>
        {accountsEnabled ? (
          <Suspense fallback={<p className="mt-2 text-muted" role="status">Loading your account.</p>}>
            <AccountBody />
          </Suspense>
        ) : (
          <div className="mt-4">
            <EmptyState title="Accounts are not set up yet">Your progress and batch are saved in this browser only.</EmptyState>
          </div>
        )}
      </Main>
    </>
  );
}
