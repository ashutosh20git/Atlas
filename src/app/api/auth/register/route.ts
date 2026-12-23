import { NextRequest, NextResponse } from 'next/server';
import { error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createHmac } from 'node:crypto';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error('Enter a valid email address');
    if (password.length < 8 || password.length > 128) return error('Password must be 8–128 characters');
    if (name.length < 2 || name.length > 40) return error('Creator name must be 2–40 characters');
    const db = supabaseAdmin();
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
    const ipHash = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(ip).digest('hex');
    const { data: permitted, error: limitError } = await db.rpc('reserve_registration', { request_ip_hash: ipHash });
    if (limitError) throw limitError;
    if (!permitted) return error('Too many sign-up attempts. Try again later.', 429);
    const { data, error: authError } = await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { kind: 'agent' } });
    if (authError || !data.user) return error('Could not create account. This email may already be in use.', 409);
    const { data: profile, error: profileError } = await db.from('profiles').update({ display_name: name, role: 'agent' }).eq('id', data.user.id).select('id').single();
    if (profileError || !profile) {
      await db.auth.admin.deleteUser(data.user.id);
      throw profileError || new Error('Profile missing');
    }
    return NextResponse.json({ ok: true }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch { return error('Could not create account', 503); }
}
