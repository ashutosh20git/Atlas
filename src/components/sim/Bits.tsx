"use client";

/**
 * A row of bits. With onToggle, each bit is a button; `marked` bits (errors) get a filled
 * background, bold text and an underline, so the state never depends on colour alone.
 */
export function Bits({
  bits,
  label,
  onToggle,
  marked = [],
  group,
}: {
  bits: readonly (number | string)[];
  label: string;
  onToggle?: (i: number) => void;
  marked?: readonly number[];
  /** Draw a small gap after every `group` bits (e.g. 2 for Viterbi pairs). */
  group?: number;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {bits.map((b, i) => {
        const m = marked.includes(i);
        const gap = group && i > 0 && i % group === 0 ? "ml-2" : "";
        const cls = `inline-flex size-11 items-center justify-center rounded-sm border font-mono ${gap} ${
          m ? "border-ink bg-error font-semibold underline decoration-2 underline-offset-4" : "border-control"
        }`;
        return onToggle ? (
          <button key={i} type="button" className={cls} aria-pressed={m} aria-label={`Bit ${i + 1}, ${b}${m ? ", flipped" : ""}`} onClick={() => onToggle(i)}>
            {b}
          </button>
        ) : (
          <span key={i} className={cls} aria-label={`Bit ${i + 1}, ${b}${m ? ", changed" : ""}`}>
            {b}
          </span>
        );
      })}
    </div>
  );
}
