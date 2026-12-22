import { NextRequest, NextResponse } from 'next/server';
import { canUpload, currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

const allowedMimes = new Map([
  ['application/pdf', 'pdf'],
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
]);

export async function GET(request: NextRequest) {
  try {
    const db = supabaseAdmin();
    const queryText = (request.nextUrl.searchParams.get('q') || '').trim().slice(0, 100).replace(/[%(),]/g, '');
    let query = db.from('assignments')
      .select('id,uploader_name,branch_id,semester,subject,academic_year,title,description,created_at,upvote_count,downvote_count')
      .eq('status', 'live').order('created_at', { ascending: false }).limit(100);
    if (queryText) query = query.or(`title.ilike.%${queryText}%,subject.ilike.%${queryText}%,description.ilike.%${queryText}%`);
    const { data, error: dbError } = await query;
    if (dbError) throw dbError;
    const user = await currentProfile(request).catch(() => null);
    const votes = user && data?.length ? await db.from('assignment_votes').select('assignment_id,value').eq('voter_id', user.profile.id).in('assignment_id', data.map(row => row.id)) : null;
    if (votes?.error) throw votes.error;
    const mine = new Map((votes?.data || []).map(vote => [vote.assignment_id, vote.value]));
    return NextResponse.json({ assignments: (data || []).map(row => ({ ...row, my_vote: mine.get(row.id) || 0 })) });
  } catch { return error('Assignments are unavailable', 503); }
}

export async function POST(request: NextRequest) {
  try {
    const user = await currentProfile(request);
    if (!user) return error('Sign in with a verified college email', 401);
    if (!canUpload(user.profile)) return error('Your account cannot upload assignments', 403);
    const body = await request.json();
    const title = String(body.title || '').trim();
    const subject = String(body.subject || '').trim();
    const description = String(body.description || '').trim();
    const academicYear = String(body.academic_year || '').trim();
    const semester = Number(body.semester);
    const files = Array.isArray(body.files) ? body.files : [];
    if (title.length < 3 || title.length > 120 || !subject || subject.length > 80 || description.length > 5000) return error('Check the title, subject and description');
    if (!Number.isInteger(semester) || semester < 1 || semester > 8 || !/^20\d{2}-\d{2}$/.test(academicYear)) return error('Check the semester and academic year');
    if (body.declaration !== true) return error('Confirm that you have the right to share these files');
    if (files.length < 1 || files.length > 5) return error('Choose 1 to 5 files');
    for (const file of files) {
      if (!file || !allowedMimes.has(file.mime) || !Number.isSafeInteger(file.bytes) || file.bytes < 1 || file.bytes > 25 * 1024 * 1024 || !String(file.name || '').trim() || String(file.name).length > 200) return error('Use PDF, PNG or JPEG files up to 25 MB each');
    }
    const db = supabaseAdmin();
    const day = new Date(); day.setUTCHours(0, 0, 0, 0);
    const hour = new Date(Date.now() - 60 * 60 * 1000);
    const [{ count: dayCount }, { count: hourCount }] = await Promise.all([
      db.from('assignments').select('id', { count: 'exact', head: true }).eq('uploader_id', user.profile.id).gte('created_at', day.toISOString()),
      db.from('assignments').select('id', { count: 'exact', head: true }).eq('uploader_id', user.profile.id).gte('created_at', hour.toISOString()),
    ]);
    if ((dayCount || 0) >= 10 || (hourCount || 0) >= 5) return error('Assignment upload limit reached. Try again later.', 429);

    const id = crypto.randomUUID();
    const { error: assignmentError } = await db.from('assignments').insert({
      id, uploader_id: user.profile.id, uploader_name: user.profile.display_name,
      branch_id: 'entc', semester, subject, academic_year: academicYear,
      title, description, status: 'uploading', declaration_accepted_at: new Date().toISOString(),
    });
    if (assignmentError) throw assignmentError;
    const fileRows = files.map((file: { name: string; mime: string; bytes: number }) => {
      const fileId = crypto.randomUUID();
      return {
        id: fileId, assignment_id: id, original_name: String(file.name).trim(),
        mime: file.mime, bytes: file.bytes,
        storage_key: `uploads/${user.profile.id}/${id}/${fileId}.${allowedMimes.get(file.mime)}`,
      };
    });
    const { error: filesError } = await db.from('assignment_files').insert(fileRows);
    if (filesError) { await db.from('assignments').delete().eq('id', id); throw filesError; }
    return NextResponse.json({ id, files: fileRows }, { status: 201 });
  } catch { return error('Could not start the assignment upload', 503); }
}
