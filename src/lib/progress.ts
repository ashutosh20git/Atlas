"use client";
import { saveStep } from "@/app/actions/account";
import { createLocalStore } from "./local-store";
import type { ProgressMap, Step, StepRecord } from "./progress-core";
import { getSession } from "./session";

// Signed-out progress, kept in this browser. Phase 2 merges it into the account on sign-in.

const steps: Step[] = ["manual", "video", "quiz", "viva"];

function parseProgress(raw: unknown): ProgressMap {
  if (!raw || typeof raw !== "object") return {};
  const out: ProgressMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(k) || !v || typeof v !== "object") continue;
    const rec: StepRecord = {};
    for (const s of steps) {
      const e = (v as Record<string, unknown>)[s] as { at?: unknown; best?: unknown } | undefined;
      if (e && typeof e.at === "string") {
        rec[s] = typeof e.best === "number" && e.best >= 0 && e.best <= 5 ? { at: e.at, best: e.best } : { at: e.at };
      }
    }
    out[k] = rec;
  }
  return out;
}

const store = createLocalStore<ProgressMap>("atlas.progress.v1", {}, parseProgress);

const key = (subject: string, slug: string) => `${subject}/${slug}`;

export function useProgress(): ProgressMap | undefined {
  return store.useValue();
}

export function recordOf(map: ProgressMap | undefined, subject: string, slug: string): StepRecord {
  return map?.[key(subject, slug)] ?? {};
}

/** When signed in, also save to the account. A failed save keeps the local copy; the next sync retries. */
function push(input: { subject: string; slug: string; step: "manual" | "video" | "quiz"; score?: number }) {
  if (getSession().status !== "signed-in") return;
  saveStep(input).catch(() => undefined);
}

export function replaceProgress(map: ProgressMap) {
  store.write(map);
}

export function readProgress(): ProgressMap {
  return store.read();
}

export function clearProgress() {
  store.write({});
}

export function markStep(subject: string, slug: string, step: Exclude<Step, "quiz" | "viva">) {
  const all = { ...store.read() };
  const rec = { ...(all[key(subject, slug)] ?? {}) };
  if (!rec[step]) rec[step] = { at: new Date().toISOString() };
  all[key(subject, slug)] = rec;
  store.write(all);
  push({ subject, slug, step });
}

/** Keeps the best quiz score. Retakes are free. */
export function recordQuiz(subject: string, slug: string, score: number) {
  const all = { ...store.read() };
  const rec = { ...(all[key(subject, slug)] ?? {}) };
  const best = Math.max(score, rec.quiz?.best ?? 0);
  rec.quiz = { at: rec.quiz?.at ?? new Date().toISOString(), best };
  all[key(subject, slug)] = rec;
  store.write(all);
  push({ subject, slug, step: "quiz", score });
}
