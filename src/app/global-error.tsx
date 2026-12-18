"use client";
import "./globals.css";

// Replaces the root layout when it fails, so it brings its own html and body.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="bg-page text-ink">
        <title>ATLAS: error</title>
        <main className="mx-auto max-w-[70ch] px-4 py-10" style={{ fontFamily: "system-ui, sans-serif" }}>
          <h1 className="text-2xl font-semibold">ATLAS did not load</h1>
          <p className="mt-2">Something went wrong on our side. Your saved progress is not affected.</p>
          <button type="button" onClick={() => retry()} className="mt-4 min-h-11 rounded-sm bg-accent px-4 font-semibold text-white">
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
