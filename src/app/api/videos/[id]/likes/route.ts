import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const db = supabaseAdmin();
    const { data: video, error: videoError } = await db.from('videos').select('id').eq('id', id).eq('status', 'ready').maybeSingle();
    if (videoError) throw videoError;
    if (!video) return error('Video not found', 404);
    const user = await currentProfile(request);
    const [{ count, error: countError }, mine] = await Promise.all([
      db.from('video_likes').select('video_id', { count: 'exact', head: true }).eq('video_id', id),
      user ? db.from('video_likes').select('video_id').eq('video_id', id).eq('profile_id', user.profile.id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    if (countError || mine.error) throw countError || mine.error;
    return NextResponse.json({ count: count || 0, liked: !!mine.data });
  } catch { return error('Could not load likes', 503); }
}

export async function POST(request: NextRequest, { params }: Context) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in to like videos', 401);
  if (user.profile.state !== 'active') return error('Your account cannot like videos', 403);
  try {
    const { id } = await params;
    const db = supabaseAdmin();
    const { data: video, error: videoError } = await db.from('videos').select('id').eq('id', id).eq('status', 'ready').maybeSingle();
    if (videoError) throw videoError;
    if (!video) return error('Video not found', 404);
    const { error: likeError } = await db.from('video_likes').upsert({ video_id: id, profile_id: user.profile.id }, { onConflict: 'video_id,profile_id' });
    if (likeError) throw likeError;
    return NextResponse.json({ liked: true });
  } catch { return error('Could not like video', 503); }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in required', 401);
  try {
    const { id } = await params;
    const { error: dbError } = await supabaseAdmin().from('video_likes').delete().eq('video_id', id).eq('profile_id', user.profile.id);
    if (dbError) throw dbError;
    return NextResponse.json({ liked: false });
  } catch { return error('Could not unlike video', 503); }
}
