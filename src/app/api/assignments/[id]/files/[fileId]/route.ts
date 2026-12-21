import { NextRequest, NextResponse } from 'next/server';
import { error } from '@/lib/server';
import { assignmentBucket, supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string; fileId: string }> };
export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const { id, fileId } = await params;
    const db = supabaseAdmin();
    const { data: assignment } = await db.from('assignments').select('status').eq('id', id).single();
    if (assignment?.status !== 'live') return error('File not found', 404);
    const { data: file } = await db.from('assignment_files')
      .select('storage_key,mime').eq('id', fileId).eq('assignment_id', id).single();
    if (!file) return error('File not found', 404);
    const { data, error: storageError } = await db.storage.from(assignmentBucket()).createSignedUrl(file.storage_key, 300);
    if (storageError || !data) throw storageError;
    return NextResponse.json({ url: data.signedUrl, mime: file.mime }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return error('File is unavailable', 503); }
}
