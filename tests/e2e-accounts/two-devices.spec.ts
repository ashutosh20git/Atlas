// Phase 2 "done when": progress follows a student across two devices.
// Needs a real (test) Supabase project, so it runs in its own suite:
//   NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... pnpm test:e2e:accounts
// Sign-in uses a magic link generated with the service key, so no inbox is needed.
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!url || !service) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY for a test project.");
const admin = createClient(url, service, { auth: { persistSession: false } });
const email = `atlas-e2e-${Date.now()}@example.test`;

async function signedInPage(browser: Browser, baseURL: string) {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo: `${baseURL}/auth/callback?next=/` } });
  if (error) throw error;
  await page.goto(data.properties.action_link);
  await expect(page.getByRole("link", { name: "Account" })).toBeVisible();
  return { ctx, page };
}

test.afterAll(async () => {
  const { data } = await admin.auth.admin.listUsers();
  const u = data.users.find((x) => x.email === email);
  if (u) await admin.auth.admin.deleteUser(u.id);
});

test("progress made signed out is merged on sign-in and shows on a second device", async ({ browser, baseURL }) => {
  // Device 1: progress before signing in.
  const d1 = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const p1 = await d1.newPage();
  await p1.goto("/labs/itct/huffman?tab=quiz");
  const quiz = p1.getByRole("tabpanel", { name: "Quiz" });
  for (const [i, text] of ["1.5 bits per symbol", "0, 10, 11", "8, 4, 2, 1, 1", "Shannon-Fano gives a longer average length", "The average code length L"].entries()) {
    await quiz.getByText(text, { exact: true }).click();
    await quiz.getByRole("button", { name: "Check answer" }).click();
    await quiz.getByRole("button", { name: i === 4 ? "See my score" : "Next question" }).click();
  }
  await expect(quiz.getByText("You scored 5 of 5.")).toBeVisible();
  const local = await p1.evaluate(() => localStorage.getItem("atlas.progress.v1"));
  await d1.close();

  // Same browser profile signs in: the local quiz result is merged into the account.
  const first = await signedInPage(browser, baseURL!);
  await first.page.evaluate((v) => localStorage.setItem("atlas.progress.v1", v!), local);
  await first.page.goto("/");
  await expect(first.page.getByText("1 of 3 steps done")).toBeVisible();
  await first.ctx.close();

  // A second device, signed in fresh, sees the same progress.
  const second = await signedInPage(browser, baseURL!);
  await second.page.goto("/");
  await expect(second.page.getByText("1 of 3 steps done")).toBeVisible();
  await expect(second.page.getByText("Left: manual and viva.")).toBeVisible();
  await second.ctx.close();
});
