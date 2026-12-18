import type { Metadata } from "next";
import Link from "next/link";
import { Main } from "@/components/AppShell";
import { TopBar } from "@/components/TopBar";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <TopBar crumbs={[]} />
      <Main>
        <h1 className="text-title font-semibold">Page not found</h1>
        <p className="mt-2">This page does not exist in ATLAS. Check the link, or go back to the overview.</p>
        <p className="mt-4">
          <Link href="/">Go to the overview</Link>
        </p>
      </Main>
    </>
  );
}
