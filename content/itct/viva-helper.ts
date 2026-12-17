import type { VivaQuestion } from "@/lib/content/schema";

/** Short form for viva bank entries. The schema still checks every field. */
export function q(
  id: string,
  level: VivaQuestion["level"],
  prompt: string,
  expectedPoints: string[],
  commonMistakes: string[],
  followUps: string[],
  readNext: { label: string; href: string },
): VivaQuestion {
  return { id, level, prompt, expectedPoints, commonMistakes, followUps, readNext };
}

export const links = (slug: string) => ({
  theory: { label: "Manual: theory", href: `/labs/itct/${slug}?tab=manual#theory` },
  sim: { label: "Manual: simulation", href: `/labs/itct/${slug}?tab=manual#simulation` },
  program: { label: "Manual: program", href: `/labs/itct/${slug}?tab=manual#program` },
  procedure: { label: "Manual: procedure", href: `/labs/itct/${slug}?tab=manual#procedure` },
});
