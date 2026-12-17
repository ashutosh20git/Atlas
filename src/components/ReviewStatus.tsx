import type { Review } from "@/lib/content/schema";

/** Never shows a reviewer or date that is not in the content file (guide 6.3). */
export function ReviewStatus({ review }: { review: Review }) {
  if (review.status === "reviewed") {
    const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${review.on}T00:00:00Z`),
    );
    return <span>Checked by {review.by}, {date}.</span>;
  }
  return <span>Not yet reviewed. Check with your teacher before relying on this.</span>;
}
