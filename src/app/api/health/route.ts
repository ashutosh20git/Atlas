import { NextResponse } from 'next/server';
import { posterBucket, supabaseAdmin, videoBucket } from '@/lib/supabase';

export async function GET() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!configured) return NextResponse.json({ ready: false, checks: { configuration: false } }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  try {
    const db = supabaseAdmin();
    const [catalog, profiles, registration, videos, posters] = await Promise.all([
      db.from('videos').select('id', { head: true, count: 'exact' }).limit(1),
      db.from('profiles').select('upload_terms_version', { head: true, count: 'exact' }).limit(1),
      db.from('registration_limits').select('ip_hash', { head: true, count: 'exact' }).limit(1),
      db.storage.getBucket(videoBucket()),
      db.storage.getBucket(posterBucket()),
    ]);
    const checks = { configuration: true, database: !catalog.error, agent_accounts: !profiles.error && !registration.error, video_storage: !videos.error, poster_storage: !posters.error };
    const ready = Object.values(checks).every(Boolean);
    return NextResponse.json({ ready, checks }, { status: ready ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ ready: false, checks: { configuration: true, database: false } }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
