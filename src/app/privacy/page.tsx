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
          {site.privacyReviewed ? null : <p className="mt-2 text-muted">Draft. The college must check this page before ATLAS launches.</p>}
          <h2 className="mt-8 text-lg font-semibold">Without an account</h2>
          <p className="mt-2">
            Your batch and preparation progress are saved only in this browser, in local storage. Nothing is sent to a server.
          </p>
          <h2 className="mt-8 text-lg font-semibold">With an account</h2>
          <p className="mt-2">ATLAS stores only what it needs:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>your email address, to sign you in</li>
            <li>an optional display name and your batch</li>
            <li>which preparation steps you finished and your best quiz score</li>
            <li>your viva answers and scores, when you use viva practice</li>
          </ul>
          <p className="mt-2">
            Viva answer text is deleted after 180 days; only the scores are kept. There are no advertising trackers and no public ranking
            of students.
          </p>
          <h2 className="mt-8 text-lg font-semibold">Export or delete it</h2>
          <p className="mt-2">
            On the Account page you can download everything ATLAS stores about you, or delete your account. Deleting removes all of it
            straight away. Without an account, clear this site&apos;s data in your browser settings.
          </p>
          <h2 className="mt-8 text-lg font-semibold">Contact</h2>
          <p className="mt-2">{site.privacyContact}</p>
        </div>
      </Main>
    </>
  );
}
