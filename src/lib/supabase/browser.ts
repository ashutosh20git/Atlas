"use client";
import { createBrowserClient } from "@supabase/ssr";
import { accountsEnabled, supabaseAnonKey, supabaseUrl } from "./env";

import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function browserClient() {
  if (!accountsEnabled) return null;
  client ??= createBrowserClient(supabaseUrl, supabaseAnonKey);
  return client;
}
