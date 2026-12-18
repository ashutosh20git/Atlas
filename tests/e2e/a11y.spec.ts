import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = ["/", "/signin", "/account", "/labs", "/labs/itct", "/labs/itct/huffman?tab=manual", "/labs/itct/huffman?tab=quiz", "/labs/itct/huffman?tab=viva", "/labs/itct/huffman?tab=references", "/labs/itct/dmc", "/labs/itct/linear-block-codes", "/labs/itct/shift-register-encoder", "/labs/itct/viterbi", "/labs/itct/bch-rs", "/labs/itct/text-file-chain", "/labs/itct/ldpc-5g", "/labs/pege", "/labs/pege/scr-vi", "/labs/pege/mosfet-vi", "/labs/pege/semi-converter", "/labs/pege/full-converter", "/labs/pege/full-converter?tab=quiz", "/labs/pege/pwm-inverter", "/labs/pege/dc-chopper", "/labs/pege/ac-regulator", "/labs/pege/pv-array", "/library/pege", "/privacy", "/library/itct", "/library/itct?kind=past_paper", "/search", "/search?q=syndrome", "/search?q=zzqx", "/admin", "/not-a-page"];

for (const path of pages) {
  test(`axe: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}
