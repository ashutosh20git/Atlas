import { describe, expect, it } from "vitest";
import { errorReport } from "@/lib/error-report";

const ctx = { routerKind: "App Router", routePath: "/search", routeType: "render", renderSource: "server-rendering", revalidateReason: undefined } as const;

describe("server error reports (guide 12 privacy)", () => {
  it("keeps the route and error kind, drops query strings and headers", () => {
    const err = Object.assign(new Error("boom"), { digest: "123" });
    const r = errorReport(err, { path: "/search?q=my%20name", method: "GET", headers: { cookie: "sb=secret", authorization: "x" } }, ctx);
    expect(r).toEqual({ at: expect.any(String), level: "error", route: "/search", routeType: "render", method: "GET", path: "/search", name: "Error", message: "boom", digest: "123" });
    expect(JSON.stringify(r)).not.toMatch(/secret|my%20name|cookie/);
  });
  it("redacts email addresses in messages", () => {
    const r = errorReport(new Error("no profile for student@college.edu"), { path: "/account", method: "POST", headers: {} }, { ...ctx, routeType: "action" });
    expect(r.message).toBe("no profile for [email]");
  });
  it("copes with thrown non-errors and caps long messages", () => {
    expect(errorReport("plain", { path: "/", method: "GET", headers: {} }, ctx).message).toBe("plain");
    expect(errorReport(new Error("x".repeat(2000)), { path: "/", method: "GET", headers: {} }, ctx).message.length).toBe(500);
  });
});
