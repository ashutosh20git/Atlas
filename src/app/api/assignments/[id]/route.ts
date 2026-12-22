import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string }> };
export async function GET(request: NextRequest, { params }: Context) {
  try {
    const { id } = await params;
    const db = supabaseAdmin();
    const { data: assignment } = await db.from('assignments').select('*').eq('id', id).single();
    if (!assignment) return error('Assignment not found', 404);
    if (assignment.status !== 'live') {
      const user = await currentProfile(request);
      if (!user || user.profile.id !== assignment.uploader_id) return error('Assignment not found', 404);
    }
    const { data: files, error: filesError } = await db.from('assignment_files')
      .select('id,assignment_id,original_name,mime,bytes').eq('assignment_id', id).order('created_at');
    if (filesError) throw filesError;
    const user = await currentProfile(request).catch(() => null);
    const { data: vote } = user ? await db.from('assignment_votes').select('value').eq('assignment_id', id).eq('voter_id', user.profile.id).maybeSingle() : { data: null };
    return NextResponse.json({ assignment: { ...assignment, my_vote: vote?.value || 0 }, files: files || [] });
  } catch { return error('Assignment is unavailable', 503); }
}
