import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { assignmentBucket, supabaseAdmin } from '@/lib/supabase';
import { sendNewUploadPush } from '@/lib/push';

type Context = { params: Promise<{ id: string }> };
export async function POST(request: NextRequest, { params }: Context) {
  try {
    const user = await currentProfile(request);
    if (!user) return error('Sign in required', 401);
    const { id } = await params;
    const db = supabaseAdmin();
    const { data: assignment } = await db.from('assignments')
      .select('id,uploader_id,status').eq('id', id).single();
    if (!assignment || assignment.uploader_id !== user.profile.id) return error('Assignment not found', 404);
    if (assignment.status === 'live') return NextResponse.json({ status: 'live' });
    if (assignment.status !== 'uploading' || user.profile.state !== 'active') return error('Assignment cannot be published', 403);
    const { data: rows, error: rowsError } = await db.from('assignment_files')
      .select('storage_key,bytes').eq('assignment_id', id);
    if (rowsError || !rows?.length) throw rowsError || new Error('No files');
    const folder = `uploads/${user.profile.id}/${id}`;
    const { data: objects, error: storageError } = await db.storage.from(assignmentBucket()).list(folder, { limit: 10 });
    if (storageError || !rows.every(row => objects?.some(object =>
      object.name === row.storage_key.split('/').pop() && Number(object.metadata?.size) === row.bytes
    ))) return error('One or more files have not finished uploading', 409);
    const { error: updateError } = await db.from('assignments').update({ status: 'live' }).eq('id', id).eq('status', 'uploading');
    if (updateError) throw updateError;
    await sendNewUploadPush('assignment', id).catch(() => {});
    return NextResponse.json({ status: 'live' });
  } catch { return error('Could not complete the assignment', 503); }
}
