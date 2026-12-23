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
    const before = request.nextUrl.searchParams.get('before');
    const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit')) || 20, 1), 50);
    let query = db.from('video_comments').select('id,video_id,author_id,body,created_at,profiles!video_comments_author_id_fkey(display_name)')
      .eq('video_id', id).eq('state', 'visible').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit);
    if (before) {
      if (Number.isNaN(Date.parse(before))) return error('Invalid cursor');
      query = query.lt('created_at', before);
    }
    const { data, error: dbError } = await query;
    if (dbError) throw dbError;
    const comments = (data || []).map(row => ({
      id: row.id, video_id: row.video_id, author_id: row.author_id, body: row.body, created_at: row.created_at,
      author_name: (row.profiles as unknown as { display_name: string } | null)?.display_name || 'Agent',
    }));
    return NextResponse.json({ comments, next: comments.length === limit ? comments[comments.length - 1].created_at : null });
  } catch { return error('Could not load comments', 503); }
}

export async function POST(request: NextRequest, { params }: Context) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in to comment', 401);
  if (user.profile.state !== 'active') return error('Your account cannot comment', 403);
  try {
    const { id } = await params;
    const body = (await request.json()).body;
    if (typeof body !== 'string' || !body.trim() || body.trim().length > 2000) return error('Comment must be 1–2000 characters');
    const db = supabaseAdmin();
    const { data: video, error: videoError } = await db.from('videos').select('id').eq('id', id).eq('status', 'ready').maybeSingle();
    if (videoError) throw videoError;
    if (!video) return error('Video not found', 404);
    const cutoff = new Date(Date.now() - 60_000).toISOString();
    const { count, error: rateError } = await db.from('video_comments').select('id', { count: 'exact', head: true })
      .eq('author_id', user.profile.id).gte('created_at', cutoff);
    if (rateError) throw rateError;
    if ((count || 0) >= 5) return error('Please wait before commenting again', 429);
    const { data, error: dbError } = await db.from('video_comments')
      .insert({ video_id: id, author_id: user.profile.id, body: body.trim() })
      .select('id,video_id,author_id,body,created_at').single();
    if (dbError || !data) throw dbError;
    return NextResponse.json({ comment: { ...data, author_name: user.profile.display_name } }, { status: 201 });
  } catch { return error('Could not post comment', 503); }
}
