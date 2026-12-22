import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in to vote', 401);
  if (user.profile.state !== 'active') return error('Your account cannot vote', 403);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return error('Invalid assignment ID');
  let value: unknown;
  try { ({ value } = await request.json()); } catch { return error('Invalid vote'); }
  if (value !== -1 && value !== 0 && value !== 1) return error('Invalid vote');
  try {
    const db = supabaseAdmin();
    const { data: assignment } = await db.from('assignments').select('id,status').eq('id', id).single();
    if (assignment?.status !== 'live') return error('Assignment not found', 404);
    const mutation = value === 0
      ? await db.from('assignment_votes').delete().eq('assignment_id', id).eq('voter_id', user.profile.id)
      : await db.from('assignment_votes').upsert({ assignment_id: id, voter_id: user.profile.id, value }, { onConflict: 'assignment_id,voter_id' });
    if (mutation.error) throw mutation.error;
    const { data: updated, error: readError } = await db.from('assignments').select('upvote_count,downvote_count').eq('id', id).single();
    if (readError) throw readError;
    return NextResponse.json({ ...updated, my_vote: value });
  } catch { return error('Could not save vote', 503); }
}
