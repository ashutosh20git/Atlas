import type { ReactNode } from "react";

/** A real table in its own scroll box, so a wide table never scrolls the page sideways.
 *  The box can take focus so keyboard users can scroll it. */
export function DataTable({ caption, children, captionHidden = true }: { caption: string; children: ReactNode; captionHidden?: boolean }) {
  return (
    <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left">
        <caption className={captionHidden ? "sr-only" : "mb-2 text-left text-muted"}>{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export const th = "border-y border-line bg-side px-3 py-2.5 text-sm font-semibold text-muted whitespace-nowrap";
export const td = "border-b border-line px-3 py-3 align-middle";
