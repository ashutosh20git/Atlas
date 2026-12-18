// What a server error report may contain (guide 12): the route and the error, never headers,
// cookies, query strings (search text) or email addresses.

type Req = { readonly path: string; readonly method: string; readonly headers?: unknown };
type Ctx = { routePath: string; routeType: string };

export function errorReport(err: unknown, request: Req, context: Ctx) {
  const e = err instanceof Error ? err : null;
  const raw = e ? e.message : String(err);
  const message = raw.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]").slice(0, 500);
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
  return {
    at: new Date().toISOString(),
    level: "error" as const,
    route: context.routePath,
    routeType: context.routeType,
    method: request.method,
    path: request.path.split("?")[0],
    name: e?.name ?? typeof err,
    message,
    ...(digest ? { digest } : {}),
  };
}
