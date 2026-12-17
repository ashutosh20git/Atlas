"use client";
import Link from "next/link";
import { useSession } from "@/lib/session";

/** "Sign in" or "Account". Hidden when accounts are not set up, so it is never a dead link. */
export function AccountLink({ className = "" }: { className?: string }) {
  const s = useSession();
  if (s.status === "off" || s.status === "loading") return null;
  return (
    <Link href={s.status === "signed-in" ? "/account" : "/signin"} className={`inline-flex min-h-11 items-center text-sm whitespace-nowrap ${className}`}>
      {s.status === "signed-in" ? "Account" : "Sign in"}
    </Link>
  );
}
