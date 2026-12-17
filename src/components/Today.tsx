"use client";
import { formatShort, formatToday } from "@/lib/schedule";
import { useNow } from "@/lib/clock";

export function Today() {
  const now = useNow();
  if (!now) return <p className="shrink-0 text-sm text-muted">{" "}</p>;
  return (
    <p className="shrink-0 text-sm whitespace-nowrap text-muted">
      <span className="lg:hidden">{formatShort(now.toISOString())}</span>
      <span className="hidden lg:inline">{formatToday(now)}</span>
    </p>
  );
}
