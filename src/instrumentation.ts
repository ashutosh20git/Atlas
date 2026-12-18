import type { Instrumentation } from "next";
import { errorReport } from "@/lib/error-report";

// Error monitoring (guide 12, Phase 7). Every server error is logged as one JSON line, which the
// host's log viewer collects. If ERROR_WEBHOOK_URL is set, the same report is also posted there
// (for example to an error tracker's ingest endpoint), with ERROR_WEBHOOK_TOKEN as a bearer token.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const report = errorReport(err, request, context);
  console.error(JSON.stringify(report));
  const url = process.env.ERROR_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(process.env.ERROR_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.ERROR_WEBHOOK_TOKEN}` } : {}) },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    console.error(JSON.stringify({ level: "error", message: "error webhook failed" }));
  }
};
