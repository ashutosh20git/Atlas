import { site } from "@/config/site";

export type SlotLike = { batch: string; subject: string; experimentSlug: string; startsAt: string; endsAt: string };

/** Earliest slot for the batch that has not ended yet (guide 6.1). */
export function nextPractical<T extends SlotLike>(slots: readonly T[], batch: string, now: Date): T | undefined {
  const t = now.getTime();
  return slots
    .filter((s) => s.batch === batch && Date.parse(s.endsAt) > t)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}

function parts(iso: string, opts: Intl.DateTimeFormatOptions) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: site.timeZone, ...opts });
  return Object.fromEntries(f.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
}

/** "Tuesday 12 January, 10:15" */
export function formatLong(iso: string): string {
  const p = parts(iso, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute}`;
}

/** "Tue 12 Jan" */
export function formatShort(iso: string): string {
  const p = parts(iso, { weekday: "short", day: "numeric", month: "short" });
  return `${p.weekday} ${p.day} ${p.month}`;
}

/** "Friday, 18 December 2026" */
export function formatToday(now: Date): string {
  const p = parts(now.toISOString(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return `${p.weekday}, ${p.day} ${p.month} ${p.year}`;
}
