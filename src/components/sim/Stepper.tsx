"use client";

/** − value + control with hard limits, so the simulator can never reach a broken state. */
export function Stepper({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = (v) => String(v),
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  const set = (v: number) => onChange(Number((Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(6)));
  return (
    <div>
      <span className="block text-sm text-muted">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - step)} className="size-11 rounded-sm border border-control text-lg disabled:opacity-40">
          −
        </button>
        <output className="w-14 text-center font-mono tabular-nums" aria-label={label}>
          {format(value)}
        </output>
        <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(value + step)} className="size-11 rounded-sm border border-control text-lg disabled:opacity-40">
          +
        </button>
      </div>
    </div>
  );
}
