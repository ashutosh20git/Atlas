"use client";
import { useId } from "react";
import { site } from "@/config/site";
import { setBatch, useBatch } from "@/lib/batch";

export function BatchPicker() {
  const batch = useBatch();
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="text-sm text-muted">
        Your batch
      </label>
      <select
        id={id}
        value={batch ?? ""}
        disabled={batch === undefined}
        onChange={(e) => setBatch(e.target.value === "" ? null : (e.target.value as (typeof site.batches)[number]))}
        className="min-h-11 rounded-sm border border-control bg-page px-3"
      >
        <option value="">Choose</option>
        {site.batches.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
    </div>
  );
}
