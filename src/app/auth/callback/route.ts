import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-redirect";
import { serverClient } from "@/lib/supabase/server";

// The emailed sign-in link lands here. Exchange the code for a session, then go back.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  const sb = await serverClient();
  if (sb && code) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(`${next}${next.includes("?") ? "&" : "?"}signedin=1`, url.origin));
  }
  return NextResponse.redirect(new URL("/signin?error=link", url.origin));
}
