import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';
import { validPushEndpoint } from '@/lib/push-endpoint';

function validSubscription(value: unknown): value is { endpoint: string; keys: { p256dh: string; auth: string } } {
  if (!value || typeof value !== 'object') return false;
  const sub = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof sub.endpoint !== 'string' || sub.endpoint.length > 2000 ||
    typeof sub.keys?.p256dh !== 'string' || sub.keys.p256dh.length > 200 ||
    typeof sub.keys?.auth !== 'string' || sub.keys.auth.length > 200) return false;
  return validPushEndpoint(sub.endpoint);
}

export async function POST(request: NextRequest) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in required', 401);
  if (user.profile.state !== 'active') return error('Your account cannot enable alerts', 403);
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_SUBJECT)
    return error('Browser alerts are not configured', 503);
  const body: unknown = await request.json().catch(() => null);
  if (!validSubscription(body)) return error('Invalid push subscription');
  const db = supabaseAdmin();
  const { data: existing, error: lookupError } = await db.from('push_subscriptions').select('user_id').eq('endpoint', body.endpoint).maybeSingle();
  if (lookupError) return error('Could not check browser alerts', 503);
  if (existing && existing.user_id !== user.profile.id) return error('This browser is linked to another account', 409);
  const { error: dbError } = existing
    ? await db.from('push_subscriptions').update({ p256dh: body.keys.p256dh, auth: body.keys.auth })
      .eq('endpoint', body.endpoint).eq('user_id', user.profile.id)
    : await db.from('push_subscriptions').insert({
      user_id: user.profile.id, endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth,
    });
  if (dbError) return error('Could not enable browser alerts', 503);
  return NextResponse.json({ enabled: true });
}

export async function DELETE(request: NextRequest) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in required', 401);
  const body = await request.json().catch(() => ({}));
  const endpoint = String(body.endpoint || '');
  if (!endpoint) return error('Missing subscription endpoint');
  const { error: dbError } = await supabaseAdmin().from('push_subscriptions').delete()
    .eq('user_id', user.profile.id).eq('endpoint', endpoint);
  if (dbError) return error('Could not disable browser alerts', 503);
  return NextResponse.json({ enabled: false });
}
