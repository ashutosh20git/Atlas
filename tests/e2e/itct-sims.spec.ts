import { expect, test, type Page } from "@playwright/test";

// Phase 3: every ITCT simulator task can be finished, and every page fits a 360px phone.
const answer = async (page: Page, wrong: string, right: string) => {
  await page.getByRole("radio", { name: wrong }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Not this one.")).toBeVisible();
  await page.getByRole("radio", { name: right }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Task complete.")).toBeVisible();
};

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
});
test.afterEach(() => expect(errors).toEqual([]));

test("Expt 2: make I(X;Y) zero", async ({ page }) => {
  await page.goto("/labs/itct/dmc");
  await expect(page.getByText("I(X;Y) is 0.1853 bits")).toBeVisible();
  const inc = page.getByRole("button", { name: "Increase P(y1 | x2)" });
  for (let i = 0; i < 10; i++) await inc.click();
  await answer(page, "Everything: with no information lost", "Nothing: both inputs give the same output probabilities");
});

test("Expt 3: two errors are miscorrected", async ({ page }) => {
  await page.goto("/labs/itct/linear-block-codes");
  const rx = page.getByRole("group", { name: "Received bits" });
  await rx.getByRole("button", { name: /^Bit 3,/ }).click();
  await expect(page.getByRole("definition").filter({ hasText: /^bit 3$/ })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: /^correct$/ })).toBeVisible();
  await rx.getByRole("button", { name: /^Bit 1,/ }).click();
  await answer(page, "The syndrome becomes 000", "The syndrome is the sum of two columns of H");
});

test("Expt 4: clock 1011 through the encoder", async ({ page }) => {
  await page.goto("/labs/itct/shift-register-encoder");
  const msg = page.getByRole("group", { name: "Message bits" });
  await msg.getByRole("button", { name: /^Bit 2,/ }).click();
  await msg.getByRole("button", { name: /^Bit 3,/ }).click();
  for (let i = 1; i <= 4; i++) await page.getByRole("button", { name: `Clock in bit ${i}` }).click();
  await expect(page.getByText("Parity read as s2 s1 s0 = 000.")).toBeVisible();
  await answer(page, "The registers were not cleared", "1011 is x³ + x + 1");
});

test("Expt 5: the guide's received word decodes, a third error breaks it", async ({ page }) => {
  await page.goto("/labs/itct/viterbi");
  await page.getByRole("button", { name: "Show all steps" }).click();
  await expect(page.getByRole("definition").filter({ hasText: /^1011$/ })).toBeVisible();
  await page.getByRole("group", { name: "Received bits" }).getByRole("button", { name: /^Bit 4,/ }).click();
  await page.getByRole("button", { name: "Show all steps" }).click();
  await answer(page, "The decoder ran out of states", "The errors made a wrong path closer");
});

test("Expt 6: three BCH errors give a wrong codeword", async ({ page }) => {
  await page.goto("/labs/itct/bch-rs");
  const rx = page.getByRole("group", { name: "Received bits" });
  for (const b of [1, 2, 3]) await rx.getByRole("button", { name: new RegExp(`^Bit ${b},`) }).click();
  await expect(page.getByText("Wrong codeword, no warning")).toBeVisible();
  await answer(page, "The decoder has a bug", "The received word is within 2 bits of a different codeword");
  await page.getByText("RS (15,11), symbols").click();
  await page.getByRole("button", { name: "Symbol 6, add an error" }).click();
  await expect(page.getByRole("definition").filter({ hasText: /^right codeword$/ })).toBeVisible();
});

test("Expt 7: Hamming protects the text", async ({ page }) => {
  await page.goto("/labs/itct/text-file-chain");
  await expect(page.getByText("With Hamming (7,4): identical to the text sent")).toBeVisible();
  const inc = page.getByRole("button", { name: "Increase Bit error rate p" });
  await inc.click();
  await inc.click();
  await expect(page.getByText("Without channel coding: differs from the text sent")).toBeVisible();
  await answer(page, "The Huffman table is lost", "Huffman code words have different lengths");
});

test("Expt 8: the case study is marked read by hand", async ({ page }) => {
  await page.goto("/labs/itct/ldpc-5g");
  await expect(page.getByRole("link", { name: /3GPP TS 38.212/ }).or(page.getByText("3GPP TS 38.212")).first()).toBeAttached();
  await page.getByRole("button", { name: "Mark the manual as read" }).click();
  await expect(page.getByText("Manual marked as read.")).toBeVisible();
});

test("no sideways scroll at 360px on any ITCT page", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const slug of ["huffman", "dmc", "linear-block-codes", "shift-register-encoder", "viterbi", "bch-rs", "text-file-chain", "ldpc-5g"]) {
    await page.goto(`/labs/itct/${slug}`);
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw, slug).toBeLessThanOrEqual(cw);
  }
});
