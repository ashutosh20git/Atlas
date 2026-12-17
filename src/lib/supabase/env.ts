// Accounts work only when the team has supplied a Supabase project (guide section 2).
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const accountsEnabled = supabaseUrl.startsWith("https://") && supabaseAnonKey.length > 20;
