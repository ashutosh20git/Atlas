"use client";
import { useId } from "react";

/** Small radio group for a setting such as the load type. Keyboard works by default. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; text: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <fieldset>
      <legend className="text-sm text-muted">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.id} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 ${value === o.id ? "border-accent bg-selected" : "border-control"}`}>
            <input type="radio" name={id} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} className="size-4 accent-accent" />
            {o.text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function IdealNote({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 max-w-[70ch] text-sm text-muted">{children}</p>;
}
