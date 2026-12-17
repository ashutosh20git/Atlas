import { expect, test } from "@playwright/test";

// Phase 1 "done when": a signed-out student can finish the simulation and the quiz on a phone.
test("signed-out student finishes the Expt 1 simulation and quiz", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-11T12:00:00+05:30"));
  await page.goto("/");
  await page.getByLabel("Your batch").selectOption("B2");
  await expect(page.getByText("Next practical: Tuesday 12 January, 10:15, batch B2 (sample timetable)")).toBeVisible();
  await expect(page.getByText("0 of 3 steps done")).toBeVisible();

  await page.getByRole("link", { name: "Continue with the manual" }).click();
  await expect(page).toHaveURL(/\/labs\/itct\/huffman\?tab=manual/);
  await expect(page.getByRole("heading", { level: 1, name: "Huffman and Shannon-Fano coding" })).toBeVisible();
  await expect(page.getByText("Not yet reviewed. Check with your teacher before relying on this.")).toBeVisible();

  // Simulation task: 6,4,3,2,1 -> 8,4,2,1,1 gives 100% efficiency.
  await expect(page.getByText("Efficiency is 96.4%. Keep changing the counts.")).toBeVisible();
  const inc = page.getByRole("button", { name: "Increase A" });
  await inc.click();
  await inc.click();
  await page.getByRole("button", { name: "Decrease C" }).click();
  await page.getByRole("button", { name: "Decrease D" }).click();
  await expect(page.getByText("Efficiency is 100%. Why?")).toBeVisible();

  await page.getByText("The counts add up to 16.").click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Not this one.")).toBeVisible();
  await page.getByText("Every probability is now a power of one half").click();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Task complete.")).toBeVisible();

  // Quiz: tab via keyboard (ARIA tabs), then answer all five correctly.
  await page.getByRole("tab", { name: "Manual" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Quiz" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/tab=quiz/);

  const answers = ["1.5 bits per symbol", "0, 10, 11", "8, 4, 2, 1, 1", "Shannon-Fano gives a longer average length", "The average code length L"];
  const quiz = page.getByRole("tabpanel", { name: "Quiz" });
  for (const [i, text] of answers.entries()) {
    await expect(quiz.getByText(`Question ${i + 1} of 5`)).toBeVisible();
    await quiz.getByText(text, { exact: true }).click();
    await quiz.getByRole("button", { name: "Check answer" }).click();
    await expect(quiz.getByText("Correct.", { exact: true })).toBeVisible();
    await quiz.getByRole("button", { name: i === 4 ? "See my score" : "Next question" }).click();
  }
  await expect(quiz.getByText("You scored 5 of 5.")).toBeVisible();
  await expect(quiz.getByText("Passed. The quiz step is done.")).toBeVisible();

  // Progress survives a reload and shows on the overview.
  await page.goto("/");
  await expect(page.getByText("2 of 3 steps done")).toBeVisible();
  await expect(page.getByText("Left: viva.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue with the viva" })).toHaveAttribute("href", "/labs/itct/huffman?tab=viva");
});

test("a failed quiz can be retaken and does not count", async ({ page }) => {
  await page.goto("/labs/itct/huffman?tab=quiz");
  const quiz = page.getByRole("tabpanel", { name: "Quiz" });
  for (let i = 0; i < 5; i++) {
    await quiz.getByRole("radio").first().check();
    await quiz.getByRole("button", { name: "Check answer" }).click();
    await quiz.getByRole("button", { name: i === 4 ? "See my score" : "Next question" }).click();
  }
  await expect(quiz.getByText(/You need 4 of 5 to pass/)).toBeVisible();
  await quiz.getByRole("button", { name: "Take the quiz again" }).click();
  await expect(quiz.getByText("Question 1 of 5")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("0 of 3 steps done")).toBeVisible();
});

test("the open tab comes from the URL", async ({ page }) => {
  await page.goto("/labs/itct/huffman?tab=references");
  await expect(page.getByRole("tab", { name: "References" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("None checked for this experiment yet")).toBeVisible();
  await page.goto("/labs/itct/huffman?tab=video");
  await expect(page.getByText("Video not added yet")).toBeVisible();
});

test("subjects without a finished page are hidden", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("PEGE Lab")).toHaveCount(0);
  await expect(page.getByText("ETA Tutorial")).toHaveCount(0);
  // With streaming, Next may send 200 before notFound() runs, so check the page, not only the status.
  await page.goto("/labs/pege");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("no sideways page scroll at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of ["/", "/labs/itct", "/labs/itct/huffman", "/labs/itct/huffman?tab=quiz", "/privacy"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("sign-in explains itself when accounts are not set up", async ({ page }) => {
  await page.goto("/signin");
  await expect(page.getByText("Accounts are not set up yet")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByText("Accounts are not set up yet")).toBeVisible();
});
