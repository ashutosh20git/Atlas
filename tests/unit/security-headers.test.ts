import { describe, expect, it } from "vitest";
import { buildCsp, securityHeaders } from "@/config/security-headers";

const directive = (csp: string, name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";

describe("content security policy (guide 12)", () => {
  it("allows only the app, Supabase and the YouTube embed", () => {
    const csp = buildCsp({ supabaseUrl: "https://abc.supabase.co", dev: false });
    expect(directive(csp, "default-src")).toBe("default-src 'self'");
    expect(directive(csp, "connect-src")).toBe("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co");
    expect(directive(csp, "frame-src")).toBe("frame-src https://www.youtube-nocookie.com");
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("adds R2 only when its public origin is configured", () => {
    expect(buildCsp({ dev: false })).not.toContain("r2");
    const csp = buildCsp({ r2Url: "https://files.example.r2.dev/some/path", dev: false });
    expect(directive(csp, "img-src")).toContain("https://files.example.r2.dev");
    expect(directive(csp, "connect-src")).toContain("https://files.example.r2.dev");
  });
  it("allows eval only in development, for React's dev tools", () => {
    expect(directive(buildCsp({ dev: true }), "script-src")).toContain("'unsafe-eval'");
  });
  it("ignores a malformed origin instead of widening the policy", () => {
    const csp = buildCsp({ supabaseUrl: "not a url; script-src *", dev: false });
    expect(csp).not.toContain("*");
    expect(directive(csp, "connect-src")).toBe("connect-src 'self'");
  });
  it("sends the other security headers", () => {
    const names = securityHeaders({ dev: false }).map((h) => h.key);
    expect(names).toEqual(expect.arrayContaining(["Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]));
  });
});
