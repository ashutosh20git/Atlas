import "server-only";
import { site } from "@/config/site";
import { accountsEnabled } from "@/lib/supabase/env";
import { anthropicModel } from "./anthropic";
import type { VivaModel } from "./engine";
import { fakeModel } from "./fake";

/** VIVA_PROVIDER picks the model: "anthropic" (needs ANTHROPIC_API_KEY) or "fake" (tests only). */
export function vivaModel(): VivaModel | null {
  const p = process.env.VIVA_PROVIDER;
  if (p === "fake") return process.env.NODE_ENV === "production" && !process.env.ALLOW_FAKE_VIVA ? null : fakeModel;
  if (p === "anthropic" && process.env.ANTHROPIC_API_KEY) return anthropicModel();
  return null;
}

/** The viva runs only with accounts, the section switched on and a model configured. */
export const vivaReady = () => accountsEnabled && site.features.vivaPractice && vivaModel() !== null;

/** Scores are shown only after the evaluation in guide 10.5 passes. Until then, feedback only. */
export const showVivaScores = () => process.env.VIVA_SHOW_SCORES === "1";

export const VIVA_LIMITS = {
  perDay: Number(process.env.VIVA_DAILY_ATTEMPTS ?? 5),
  perMonth: Number(process.env.VIVA_MONTHLY_ATTEMPTS ?? 2000),
};
