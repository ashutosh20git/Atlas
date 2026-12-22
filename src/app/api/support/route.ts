import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createJiraTicket } from '@/lib/support';

export async function GET(request: NextRequest) {
  try {
    const user = await currentProfile(request);
    if (!user) return error('Sign in to view support tickets', 401);
    const db = supabaseAdmin();
    const moderator = request.nextUrl.searchParams.get('queue') === '1';
    if (moderator && (user.profile.role !== 'maintainer' || user.profile.state !== 'active')) return error('Maintainer access required', 403);
    let query = db.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(100);
    if (!moderator) query = query.eq('requester_id', user.profile.id);
    const { data, error: dbError } = await query;
    if (dbError) throw dbError;
    return NextResponse.json({ tickets: data || [] });
  } catch { return error('Could not load support tickets', 503); }
}

export async function POST(request: NextRequest) {
  const user = await currentProfile(request);
  if (!user) return error('Sign in to contact support', 401);
  if (user.profile.state !== 'active') return error('Your account cannot create tickets', 403);
  let body: { subject?: unknown; description?: unknown };
  try { body = await request.json(); } catch { return error('Invalid request'); }
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (subject.length < 3 || subject.length > 120 || description.length < 10 || description.length > 5000) return error('Enter a subject (3–120 characters) and details (10–5000 characters)');
  try {
    const db = supabaseAdmin();
    const { count, error: countError } = await db.from('support_tickets').select('id', { count: 'exact', head: true }).eq('requester_id', user.profile.id).gte('created_at', new Date(Date.now() - 60_000).toISOString());
    if (countError) throw countError;
    if (count && count > 0) return error('Please wait a minute before creating another ticket', 429);
    const jiraKey = await createJiraTicket(subject, description, user.email);
    const { data, error: dbError } = await db.from('support_tickets').insert({ requester_id: user.profile.id, requester_email: user.email, subject, description, jira_key: jiraKey }).select('*').single();
    if (dbError) throw dbError;
    return NextResponse.json({ ticket: data }, { status: 201 });
  } catch (cause) { return error(cause instanceof Error ? cause.message : 'Could not create ticket', 503); }
}
