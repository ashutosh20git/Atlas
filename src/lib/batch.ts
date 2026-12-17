"use client";
import { site, type Batch } from "@/config/site";
import { createLocalStore } from "./local-store";

const store = createLocalStore<Batch | null>("atlas.batch.v1", null, (raw) =>
  typeof raw === "string" && (site.batches as readonly string[]).includes(raw) ? (raw as Batch) : null,
);

/** undefined while loading, null when the student has not picked a batch. */
export const useBatch = store.useValue;
export const setBatch = (b: Batch | null) => store.write(b);
