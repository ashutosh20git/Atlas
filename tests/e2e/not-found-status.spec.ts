import { expect, test } from "@playwright/test";

// Streaming starts with a 200, so unknown slugs are rejected in the proxy before rendering.
test("unknown subject, experiment and library URLs return a real 404", async ({ request, page }) => {
  for (const p of ["/labs/nope", "/labs/itct/nope", "/labs/nope/huffman", "/library/nope"]) {
    const r = await request.get(p);
    expect(r.status(), p).toBe(404);
    expect(await r.text(), p).toContain("Page not found");
  }
  for (const p of ["/labs/itct", "/labs/itct/huffman", "/labs/pege/scr-vi?tab=practice", "/library/pege?kind=notes", "/library", "/library/eta", "/library/esd-rtos"]) {
    expect((await request.get(p)).status(), p).toBe(200);
  }
  const res = await page.goto("/labs/itct/nope");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(page).toHaveTitle(/Page not found/);
});
