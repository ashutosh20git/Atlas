import type { Metadata } from "next";
import { Main } from "@/components/AppShell";
import { TopBar } from "@/components/TopBar";
import { site } from "@/config/site";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <>
      <TopBar crumbs={[{ label: "Privacy" }]} />
      <Main>
        <div className="max-w-[70ch]">
          <h1 className="text-title font-semibold">Privacy</h1>
          <p className="mt-2 text-muted">Draft. The college must check this page before ATLAS launches.</p>
          <h2 className="mt-8 text-lg font-semibold">What is stored now</h2>
          <p className="mt-2">
            ATLAS has no accounts yet. Your batch and your preparation progress are saved only in this browser, in local storage. Nothing
            is sent to a server and there are no advertising trackers.
          </p>
          <h2 className="mt-8 text-lg font-semibold">How to delete it</h2>
          <p className="mt-2">Clear this site&apos;s data in your browser settings. That removes your batch and progress.</p>
          <h2 className="mt-8 text-lg font-semibold">Contact</h2>
          <p className="mt-2">{site.privacyContact}</p>
        </div>
      </Main>
    </>
  );
}
