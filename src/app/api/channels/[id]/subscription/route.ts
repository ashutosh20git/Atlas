import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const user = await currentProfile(request);
  if (!user) return NextResponse.json({ subscribed: false });
  const { id } = await params;
  const { data, error: dbError } = await supabaseAdmin().from('channel_subscriptions')
    .select('channel_id').eq('subscriber_id', user.profile.id).eq('channel_id', id).maybeSingle();
  if (dbError) return error('Could not check subscription', 503);
  return NextResponse.json({ subscribed: !!data });
}

export async function POST(request: NextRequest, { params }: Context) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in to subscribe', 401);
  if (user.profile.state !== 'active') return error('Your account cannot subscribe', 403);
  const { id } = await params;
  if (id === user.profile.id) return error('You cannot subscribe to yourself');
  const db = supabaseAdmin();
  const { data: channel } = await db.from('profiles').select('id').eq('id', id).maybeSingle();
  if (!channel) return error('Channel not found', 404);
  const { error: dbError } = await db.from('channel_subscriptions')
    .upsert({ subscriber_id: user.profile.id, channel_id: id }, { onConflict: 'subscriber_id,channel_id' });
  if (dbError) return error('Could not subscribe', 503);
  return NextResponse.json({ subscribed: true });
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in required', 401);
  const { id } = await params;
  const { error: dbError } = await supabaseAdmin().from('channel_subscriptions').delete()
    .eq('subscriber_id', user.profile.id).eq('channel_id', id);
  if (dbError) return error('Could not unsubscribe', 503);
  return NextResponse.json({ subscribed: false });
}
