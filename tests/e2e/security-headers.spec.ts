import { expect, test } from "@playwright/test";

test("every page sends the content security policy and security headers", async ({ request }) => {
  for (const path of ["/", "/labs/pege/scr-vi", "/privacy"]) {
    const res = await request.get(path);
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("default-src 'self'");
    expect(h["content-security-policy"]).toContain("frame-src https://www.youtube-nocookie.com");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-powered-by"]).toBeUndefined();
  }
});
