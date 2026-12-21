import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in required', 401);
  const { data, error: dbError } = await supabaseAdmin().from('notifications')
    .select('id,kind,content_id,title,subject,created_at,read_at')
    .eq('recipient_id', user.profile.id).order('created_at', { ascending: false }).limit(50);
  if (dbError) return error('Could not load notifications', 503);
  return NextResponse.json({ notifications: data || [] });
}

export async function PATCH(request: NextRequest) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in required', 401);
  const body = await request.json().catch(() => ({}));
  const db = supabaseAdmin();
  let query = db.from('notifications').update({ read_at: new Date().toISOString() })
    .eq('recipient_id', user.profile.id).is('read_at', null);
  if (body.id) query = query.eq('id', String(body.id));
  const { error: dbError } = await query;
  if (dbError) return error('Could not mark notifications as read', 503);
  return NextResponse.json({ ok: true });
}
