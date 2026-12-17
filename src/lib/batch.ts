"use client";
import { site, type Batch } from "@/config/site";
import { saveBatch } from "@/app/actions/account";
import { createLocalStore } from "./local-store";
import { getSession } from "./session";

const store = createLocalStore<Batch | null>("atlas.batch.v1", null, (raw) =>
  typeof raw === "string" && (site.batches as readonly string[]).includes(raw) ? (raw as Batch) : null,
);

/** undefined while loading, null when the student has not picked a batch. */
export const useBatch = store.useValue;
export function setBatch(b: Batch | null) {
  store.write(b);
  if (getSession().status === "signed-in") saveBatch(b).catch(() => undefined);
}

/** Set from the account without echoing back to the server. */
export function setBatchLocal(b: Batch | null) {
  store.write(b);
}

export const readBatch = store.read;
