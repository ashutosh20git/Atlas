"use client";
import { markStep, recordOf, useProgress } from "@/lib/progress";
import { Button } from "./Button";

/** Used for steps that end on the student's word: Manual (no simulation) and Video. */
export function MarkStepButton({ subject, slug, step, label, doneText }: { subject: string; slug: string; step: "manual" | "video"; label: string; doneText: string }) {
  const progress = useProgress();
  const done = recordOf(progress, subject, slug)[step] !== undefined;
  if (progress === undefined) return null;
  return done ? <p className="font-semibold">{doneText}</p> : <Button onClick={() => markStep(subject, slug, step)}>{label}</Button>;
}
