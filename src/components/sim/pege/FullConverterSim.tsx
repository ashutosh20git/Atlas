"use client";
import { ConverterSim } from "./ConverterSim";

// The Expt 4 virtual bench is on the Practice lab tab.
export function FullConverterSim({ subject, slug }: { subject: string; slug: string }) {
  return <ConverterSim subject={subject} slug={slug} type="full" />;
}
