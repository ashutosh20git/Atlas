import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isUnknownContentPath } from "@/lib/known-paths";

// Refreshes the Supabase session cookie on each request. Does nothing when accounts are off.
export async function proxy(request: NextRequest) {
  // Unknown subject or experiment: answer 404 now. Rewriting to a path no route matches renders
  // the app's not-found page with a 404 status; the page's own notFound() would stream a 200.
  if (isUnknownContentPath(request.nextUrl.pathname)) {
    return NextResponse.rewrite(new URL("/page-not-found", request.url));
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key) return response;
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await sb.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp|pdf)$).*)"],
};
