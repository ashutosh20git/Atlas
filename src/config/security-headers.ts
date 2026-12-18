// Security headers (guide 12): a content security policy that allows only the app, Supabase,
// R2 (when configured) and the YouTube embed. Cache Components and partial prerendering rule
// out nonces (see node_modules/next/dist/docs/app/guides/content-security-policy.md), so inline
// scripts Next.js needs are allowed with 'unsafe-inline'; every other source is closed.

type Options = { supabaseUrl?: string; r2Url?: string; dev: boolean };

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

export function buildCsp({ supabaseUrl, r2Url, dev }: Options) {
  const sb = origin(supabaseUrl);
  const r2 = origin(r2Url);
  const connect = ["'self'", ...(sb ? [sb, sb.replace(/^http/, "ws")] : []), ...(r2 ? [r2] : [])];
  const img = ["'self'", "blob:", "data:", ...(r2 ? [r2] : [])];
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${img.join(" ")}`,
    "font-src 'self'",
    `connect-src ${connect.join(" ")}`,
    "frame-src https://www.youtube-nocookie.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function securityHeaders(o: { dev: boolean }) {
  return [
    { key: "Content-Security-Policy", value: buildCsp({ supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, r2Url: process.env.R2_PUBLIC_URL, dev: o.dev }) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ];
}
