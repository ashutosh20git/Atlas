import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string; commentId: string }> };

export async function DELETE(request: NextRequest, { params }: Context) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in required', 401);
  try {
    const { id, commentId } = await params;
    const db = supabaseAdmin();
    const { data: comment, error: lookupError } = await db.from('video_comments').select('id,author_id,video_id').eq('id', commentId).eq('video_id', id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!comment) return error('Comment not found', 404);
    const { data: video, error: videoError } = await db.from('videos').select('uploader_id').eq('id', id).single();
    if (videoError) throw videoError;
    const moderator = user.profile.role === 'maintainer' && user.profile.state === 'active';
    if (comment.author_id !== user.profile.id && video?.uploader_id !== user.profile.id && !moderator) return error('Not allowed to remove this comment', 403);
    const { error: dbError } = await db.from('video_comments').update({ state: 'removed', updated_at: new Date().toISOString() }).eq('id', commentId);
    if (dbError) throw dbError;
    return NextResponse.json({ removed: true });
  } catch { return error('Could not remove comment', 503); }
}
