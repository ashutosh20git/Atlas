import { KIND_LABEL, type PublicResource } from "@/lib/data/public";

const fmtDate = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${d}T00:00:00+05:30`));

/** Checked resources. Files download through a short-lived signed link; links open the source. */
export function ResourceList({ items }: { items: PublicResource[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((r) => (
        <li key={r.id} className="py-3">
          <a
            href={r.has_file ? `/api/resources/${r.id}/file` : r.external_url!}
            {...(r.has_file ? {} : { target: "_blank", rel: "noreferrer" })}
            className="font-semibold"
          >
            {r.title}
            <span className="sr-only">{r.has_file ? " (downloads a file)" : " (opens in a new tab)"}</span>
          </a>
          <span className="block text-sm text-muted">
            {KIND_LABEL[r.kind]}. {r.source_label}. {r.has_file ? "File" : "Link"}.
            {r.checked_by && r.checked_on ? ` Checked by ${r.checked_by}, ${fmtDate(r.checked_on)}.` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
