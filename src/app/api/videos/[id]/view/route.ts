import { NextRequest, NextResponse } from 'next/server';
import { error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string }> };
export async function POST(request: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    if (!/^[a-f0-9-]{36}$/i.test(id)) return error('Video not found', 404);
    const cookie = `watched_${id.replaceAll('-', '')}`;
    if (request.cookies.get(cookie)) return NextResponse.json({ counted: false });
    const { data, error: dbError } = await supabaseAdmin().rpc('record_video_view', { video_id: id });
    if (dbError) throw dbError;
    const response = NextResponse.json({ counted: data !== null, view_count: data });
    if (data !== null) response.cookies.set(cookie, '1', { httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:', maxAge: 86400, path: '/' });
    return response;
  } catch { return error('Could not record view', 503); }
}
