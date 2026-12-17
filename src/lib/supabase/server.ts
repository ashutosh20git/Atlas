import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { accountsEnabled, supabaseAnonKey, supabaseUrl } from "./env";

/** Supabase client acting as the signed-in user (RLS applies). Null when accounts are off. */
export async function serverClient() {
  if (!accountsEnabled) return null;
  const store = await cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

/** The verified user (checked with Supabase Auth, not just read from the cookie), or null. */
export async function currentUser() {
  const sb = await serverClient();
  if (!sb) return { sb: null, user: null } as const;
  const { data } = await sb.auth.getUser();
  return { sb, user: data.user ?? null } as const;
}
