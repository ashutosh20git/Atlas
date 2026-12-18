import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { it } from "vitest";
import { site } from "@/config/site";
import { BENCH_CONFIRMED_BY } from "@/lib/sim/pege/bench";
import { launchFindings, launchReport, type LaunchInput } from "@/lib/launch-check";

// `pnpm launch:check`: writes docs/launch-status.md and fails while any blocker remains.
// Run it with the production environment so the env and database checks mean something.
const metas = import.meta.glob<{ default: LaunchInput["experiments"][number] }>("../../content/*/*/meta.ts", { eager: true });

async function sampleRows(): Promise<number | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { count, error } = await createClient(url, key, { auth: { persistSession: false } })
    .from("practical_slots")
    .select("id", { count: "exact", head: true })
    .eq("is_sample", true);
  return error ? null : (count ?? 0);
}

it("launch check", async () => {
  const evalDoc = "docs/viva-eval-ai.md";
  const findings = launchFindings({
    site: { ...site, vivaPractice: site.features.vivaPractice },
    env: process.env,
    experiments: Object.values(metas).map((m) => m.default),
    benchConfirmedBy: BENCH_CONFIRMED_BY,
    vivaEvalPassed: existsSync(evalDoc) && readFileSync(evalDoc, "utf8").includes("Result: **PASS"),
    sampleSlotsInDatabase: await sampleRows(),
  });
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  writeFileSync("docs/launch-status.md", launchReport(findings, date) + "\n");
  const blockers = findings.filter((f) => f.level === "blocker");
  console.log(`launch check: ${blockers.length} blockers, ${findings.length - blockers.length} other items. See docs/launch-status.md.`);
  if (blockers.length) throw new Error(`Not ready to launch:\n${blockers.map((b) => `- ${b.area}: ${b.text}`).join("\n")}`);
});
