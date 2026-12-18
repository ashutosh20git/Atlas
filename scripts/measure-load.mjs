// Guide 12: experiment pages should be usable within 3 seconds on a mid-range phone on 4G.
// Measures a production server (default http://localhost:3200) with Lighthouse's mobile
// throttling: 4x CPU slowdown, 150 ms round trip, 1.6 Mbit/s down, 750 kbit/s up, empty cache.
// "Usable" = a simulator stepper reacts to a tap (the page is hydrated), timed from navigation start.
// Usage: pnpm build && pnpm start -p 3200, then node scripts/measure-load.mjs
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3200";
const pages = ["itct/huffman", "itct/dmc", "itct/text-file-chain", "pege/scr-vi", "pege/semi-converter", "pege/full-converter", "pege/pwm-inverter", "pege/pv-array"];

const browser = await chromium.launch();
const rows = [];
for (const p of pages) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let bytes = 0;
  cdp.on("Network.loadingFinished", (e) => (bytes += e.encodedDataLength));
  await page.goto(`${base}/labs/${p}`, { waitUntil: "commit" });
  await page.getByRole("heading", { level: 1 }).waitFor();
  const r = await page.evaluate(async () => {
    const deadline = performance.now() + 20_000;
    const fcp = () => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
    const find = () => [...document.querySelectorAll('button[aria-label^="Increase"]')].find((b) => !b.disabled) ?? null;
    const read = (b) => b?.parentElement?.querySelector("output")?.textContent ?? null;
    let first = null;
    while (!first && performance.now() < deadline) {
      first = find();
      if (!first) await new Promise((res) => setTimeout(res, 50));
    }
    if (!first) return { fcp: fcp(), usable: null };
    // Re-query each time: hydration can replace the server-rendered nodes.
    while (performance.now() < deadline) {
      const b = find();
      const before = read(b);
      b?.click();
      await new Promise((res) => setTimeout(res, 30));
      if (before !== null && read(find()) !== before) return { fcp: fcp(), usable: performance.now() };
    }
    return { fcp: fcp(), usable: -1 };
  });
  await page.waitForLoadState("networkidle").catch(() => {});
  const row = { page: p, fcpMs: r.fcp && Math.round(r.fcp), usableMs: r.usable === null ? "no stepper" : r.usable < 0 ? "timed out" : Math.round(r.usable), transferKB: Math.round(bytes / 1024) };
  console.log(JSON.stringify(row));
  rows.push(row);
  await ctx.close();
}

// The 3D bench (guide 8.2) loads only when opened: time from the tap to a drawn scene, same throttling.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(`${base}/labs/pege/full-converter`);
  await page.waitForLoadState("networkidle");
  let bytes = 0;
  cdp.on("Network.loadingFinished", (e) => (bytes += e.encodedDataLength));
  const btn = page.getByRole("button", { name: "Open the virtual bench" });
  // Wait for hydration: the button works only then.
  await page.waitForFunction(() => document.querySelector("button") && Object.keys(document.querySelector("button")).some((k) => k.startsWith("__react")));
  const t0 = Date.now();
  await btn.click();
  await page.locator('[aria-label^="3D bench"] canvas').waitFor();
  await page.waitForFunction(() => {
    const c = document.querySelector('[aria-label^="3D bench"] canvas');
    return c && c.width > 0;
  });
  await page.waitForTimeout(0);
  const benchMs = Date.now() - t0;
  await page.waitForLoadState("networkidle");
  const row = { page: "pege/full-converter: open 3D bench", benchMs, extraKB: Math.round(bytes / 1024) };
  console.log(JSON.stringify(row));
  rows.push(row);
  await ctx.close();
}

await browser.close();
console.table(rows);
const slow = rows.filter((r) => ("benchMs" in r ? r.benchMs > 3000 : typeof r.usableMs !== "number" ? r.usableMs === "timed out" : r.usableMs > 3000));
console.log(slow.length ? `Over 3 s: ${slow.map((r) => r.page).join(", ")}` : "Every page with a stepper, and the 3D bench, was usable within 3 s.");
