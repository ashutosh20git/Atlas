import type { Step } from "@/lib/progress-core";
import type { SlotLike } from "@/lib/schedule";

export type OverviewExperiment = { subject: string; slug: string; number: number; title: string; shortTitle: string; steps: Step[] | null };
export type OverviewSubject = { slug: string; name: string; shortName: string; assessment: string; experiments: OverviewExperiment[] };
export type OverviewSlot = SlotLike & { isSample: boolean };
