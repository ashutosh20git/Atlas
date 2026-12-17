import { expect, test } from "@playwright/test";

test("the library lists modules, filters by type and shows official links", async ({ page }) => {
  await page.goto("/library/itct");
  await expect(page.getByRole("heading", { level: 1, name: "Library: ITCT Lab" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Module I: Information theory and source coding/ })).toBeVisible();
  await expect(page.getByText("No checked resources for this module yet").first()).toBeVisible();
  await page.getByRole("link", { name: "Past paper" }).click();
  await expect(page).toHaveURL(/kind=past_paper/);
  await expect(page.getByRole("link", { name: "Past paper" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("No checked past paper for this module yet").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /NPTEL: Coding Theory/ })).toHaveAttribute("href", "https://nptel.ac.in/courses/117106031");
  // Without accounts there is nothing to suggest into, so the form is hidden, not broken.
  await expect(page.getByRole("heading", { name: "Suggest a resource" })).toHaveCount(0);
});

test("/library goes to the first subject, and the menu links to it", async ({ page }) => {
  await page.goto("/library");
  await expect(page).toHaveURL(/\/library\/itct$/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Library" }).first()).toHaveAttribute("href", "/library/itct");
});

test("search finds experiments and syllabus topics", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    await page.getByRole("link", { name: "Search", exact: true }).click();
    await page.getByRole("searchbox").fill("syndrome");
  } else {
    await page.getByRole("searchbox", { name: "Search ATLAS" }).fill("syndrome");
  }
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=syndrome/);
  await expect(page.getByText(/\d+ results? for/)).toBeVisible();
  await expect(page.getByRole("link", { name: /ITCT 3\. / })).toBeVisible();
  await expect(page.getByRole("link", { name: /Module II: Linear block codes/ })).toBeVisible();
  await page.getByRole("link", { name: /ITCT 3\. / }).click();
  await expect(page).toHaveURL(/\/labs\/itct\/linear-block-codes/);
});

test("search says plainly when nothing matches", async ({ page }) => {
  await page.goto("/search?q=zzqx");
  await expect(page.getByText('Nothing found for "zzqx"')).toBeVisible();
});

test("the admin page explains that accounts are off", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByText("Accounts are not set up yet")).toBeVisible();
});

test("the viva section stays hidden until a model is set up", async ({ page }) => {
  expect((await page.goto("/viva"))?.status()).toBe(404);
  expect((await page.goto("/viva/itct/huffman"))?.status()).toBe(404);
  await page.goto("/labs/itct/huffman?tab=viva");
  await expect(page.getByText("AI viva practice is switched off")).toBeVisible();
  await expect(page.getByRole("link", { name: "Viva practice" })).toHaveCount(0);
});
