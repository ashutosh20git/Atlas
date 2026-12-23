import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let browserClient: SupabaseClient | null = null;
export function supabaseBrowser() {
  if (browserClient) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  browserClient = createClient(url, key);
  return browserClient;
}
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase is not configured');
  return createClient(url, key, {auth:{autoRefreshToken:false,persistSession:false}});
}
export function videoBucket() { return process.env.SUPABASE_VIDEO_BUCKET || 'videos'; }
export function posterBucket() { return process.env.SUPABASE_POSTER_BUCKET || 'video-posters'; }
export function assignmentBucket() { return process.env.SUPABASE_ASSIGNMENT_BUCKET || 'assignments'; }
export function videoTusEndpoint() {
  const origin = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const url = new URL(origin);
  if (!process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL && url.hostname.endsWith('.supabase.co')) {
    url.hostname = url.hostname.replace(/\.supabase\.co$/, '.storage.supabase.co');
  }
  return `${url.origin}/storage/v1/upload/resumable`;
}
