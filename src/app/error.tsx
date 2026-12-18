"use client";
import Link from "next/link";
import { Button } from "@/components/Button";

// Shown when a page fails on the server or in the browser. The details are in the server log.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto max-w-[70ch] px-4 py-10">
      <h1 className="text-title font-semibold">This page did not load</h1>
      <p className="mt-2">Something went wrong on our side. Your saved progress is not affected. Try again, or go back to the overview.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => retry()}>Try again</Button>
        <Link href="/" className="inline-flex min-h-11 items-center px-2 underline">Go to the overview</Link>
      </div>
    </main>
  );
}
