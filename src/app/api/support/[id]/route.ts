import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';
import { assignJiraTicket, jiraDocument, jiraRequest, sendSupportReply, type SupportStatus, type SupportTicket } from '@/lib/support';

const statuses: SupportStatus[] = ['open', 'in_review', 'assigned', 'resolved'];

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentProfile(request);
  if (!user || user.profile.role !== 'maintainer' || user.profile.state !== 'active') return error('Maintainer access required', 403);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return error('Invalid ticket ID');
  let body: { status?: unknown; team?: unknown; reply?: unknown; retryEmail?: unknown };
  try { body = await request.json(); } catch { return error('Invalid request'); }
  const db = supabaseAdmin();
  const { data: raw, error: lookupError } = await db.from('support_tickets').select('*').eq('id', id).single();
  if (lookupError || !raw) return error('Ticket not found', 404);
  const ticket = raw as SupportTicket;
  if (body.retryEmail === true) {
    if (!ticket.reply || ticket.reply_sent_at) return error('There is no pending email to retry');
    try {
      await sendSupportReply(ticket);
      const { error: updateError } = await db.from('support_tickets').update({ reply_sent_at: new Date().toISOString() }).eq('id', id);
      if (updateError) throw updateError;
      return NextResponse.json({ emailSent: true });
    } catch (cause) { return error(cause instanceof Error ? cause.message : 'Could not send email', 503); }
  }
  const status = body.status;
  const team = typeof body.team === 'string' ? body.team.trim() : '';
  const reply = typeof body.reply === 'string' ? body.reply.trim() : '';
  if (typeof status !== 'string' || !statuses.includes(status as SupportStatus)) return error('Invalid status');
  if (team.length > 50 || reply.length > 5000 || (reply.length > 0 && reply.length < 2)) return error('Invalid team or reply');
  if (status === 'assigned' && !team) return error('Choose a team before assigning');
  if (ticket.reply && reply) return error('This ticket already has a moderator reply');
  if (reply && !process.env.RESEND_API_KEY) return error('Support email is not configured', 503);
  try {
    if (team !== (ticket.assigned_team || '')) await assignJiraTicket(ticket.jira_key, team);
    if (reply) await jiraRequest(`issue/${encodeURIComponent(ticket.jira_key)}/comment`, 'POST', { body: jiraDocument(`Moderator reply to ${ticket.requester_email}:\n${reply}`) });
    const changes: Record<string, string | null> = { status, assigned_team: team || null, updated_at: new Date().toISOString() };
    if (reply) { changes.reply = reply; changes.reply_sent_at = null; }
    const { data, error: updateError } = await db.from('support_tickets').update(changes).eq('id', id).select('*').single();
    if (updateError) throw updateError;
    const updated = data as SupportTicket;
    if (reply) {
      try {
        await sendSupportReply(updated);
        const sentAt = new Date().toISOString();
        const { error: sentError } = await db.from('support_tickets').update({ reply_sent_at: sentAt }).eq('id', id);
        if (sentError) throw sentError;
        updated.reply_sent_at = sentAt;
      } catch (cause) { return NextResponse.json({ ticket: updated, error: cause instanceof Error ? cause.message : 'Email delivery failed' }, { status: 502 }); }
    }
    return NextResponse.json({ ticket: updated });
  } catch (cause) { return error(cause instanceof Error ? cause.message : 'Could not update ticket', 503); }
}
