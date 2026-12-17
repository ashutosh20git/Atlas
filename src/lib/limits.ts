import "server-only";
import { headers } from "next/headers";
import { createLimiter } from "./rate-limit";

// Per-instance limits (guide 12). Keys are the client address.
export const limits = {
  signIn: createLimiter({ limit: 5, windowMs: 10 * 60_000 }),
  search: createLimiter({ limit: 60, windowMs: 60_000 }),
  submit: createLimiter({ limit: 10, windowMs: 60 * 60_000 }),
  viva: createLimiter({ limit: 10, windowMs: 60 * 60_000 }),
};

export async function clientKey(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}
