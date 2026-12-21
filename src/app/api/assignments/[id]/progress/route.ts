import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { assignmentBucket, supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string }> };
export async function GET(request: NextRequest, { params }: Context) {
  try {
    const user = await currentProfile(request);
    if (!user) return error('Sign in required', 401);
    const { id } = await params;
    const db = supabaseAdmin();
    const { data: assignment } = await db.from('assignments')
      .select('id,uploader_id,status').eq('id', id).single();
    if (!assignment || assignment.uploader_id !== user.profile.id) return error('Assignment not found', 404);
    if (assignment.status === 'live') return NextResponse.json({ status: 'live', uploaded: [] });
    if (assignment.status !== 'uploading') return error('Assignment is unavailable', 409);
    const { data: files, error: filesError } = await db.from('assignment_files')
      .select('id,storage_key,bytes').eq('assignment_id', id);
    if (filesError) throw filesError;
    const { data: objects, error: storageError } = await db.storage.from(assignmentBucket())
      .list(`uploads/${user.profile.id}/${id}`, { limit: 10 });
    if (storageError) throw storageError;
    const uploaded = (files || []).filter(file => objects?.some(object =>
      object.name === file.storage_key.split('/').pop() && Number(object.metadata?.size) === file.bytes
    )).map(file => file.id);
    return NextResponse.json({ status: 'uploading', uploaded });
  } catch { return error('Could not check upload progress', 503); }
}
