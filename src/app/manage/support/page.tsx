'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { api } from '@/lib/client';
import type { SupportStatus, SupportTicket } from '@/lib/support';

const statuses: { value: SupportStatus; label: string }[] = [
  { value: 'open', label: 'Open' }, { value: 'in_review', label: 'In review' },
  { value: 'assigned', label: 'Assigned' }, { value: 'resolved', label: 'Resolved' },
];
const teams = ['Academic', 'Technical', 'Content', 'Other'];

export default function SupportQueuePage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { status: SupportStatus; team: string; reply: string }>>({});
  useEffect(() => {
    api('/api/support?queue=1').then(data => {
      setTickets(data.tickets);
      setDrafts(Object.fromEntries((data.tickets as SupportTicket[]).map(ticket => [ticket.id, { status: ticket.status, team: ticket.assigned_team || '', reply: '' }])));
    }).catch(cause => setError(cause instanceof Error ? cause.message : 'Could not load queue')).finally(() => setLoading(false));
  }, []);
  async function save(ticket: SupportTicket, retryEmail = false) {
    setBusy(ticket.id); setError('');
    try {
      const result = await api(`/api/support/${ticket.id}`, { method: 'PATCH', body: JSON.stringify(retryEmail ? { retryEmail: true } : drafts[ticket.id]) });
      setTickets(current => current.map(item => item.id === ticket.id ? (result.ticket || { ...item, reply_sent_at: new Date().toISOString() }) : item));
      setDrafts(current => ({ ...current, [ticket.id]: { ...current[ticket.id], reply: '' } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update ticket');
      // An email failure can happen after the ticket is saved; reload to expose retry.
      const result = await api('/api/support?queue=1').catch(() => null);
      if (result) setTickets(result.tickets);
    } finally { setBusy(null); }
  }
  return <AppShell search={false}><div className="support-page"><div className="page-heading"><div className="eyebrow">MAINTAINER TOOLS</div><h1>Support queue</h1><p>Review requests, assign their Jira issue, and send a reply by email.</p></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {loading ? <p className="muted">Loading tickets…</p> : tickets.length === 0 ? <p className="muted">No support tickets yet.</p> : tickets.map(ticket => <article className="support-ticket" key={ticket.id}>
      <div className="support-ticket-head"><div><strong>{ticket.subject}</strong><small>{ticket.jira_key} · {ticket.requester_email} · {new Date(ticket.created_at).toLocaleString()}</small></div><span className={`support-status status-${ticket.status}`}>{ticket.status.replace('_', ' ')}</span></div>
      <p className="support-description">{ticket.description}</p>
      <div className="support-controls"><label>Status<select value={drafts[ticket.id]?.status || ticket.status} onChange={event => setDrafts(current => ({ ...current, [ticket.id]: { ...current[ticket.id], status: event.target.value as SupportStatus } }))}>{statuses.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label>Assign team<select value={drafts[ticket.id]?.team || ''} onChange={event => setDrafts(current => ({ ...current, [ticket.id]: { ...current[ticket.id], team: event.target.value } }))}><option value="">Unassigned</option>{teams.map(team => <option key={team}>{team}</option>)}</select></label></div>
      {ticket.reply ? <div className="support-reply"><strong>Reply</strong><p>{ticket.reply}</p><small>{ticket.reply_sent_at ? 'Email sent' : 'Email delivery pending'}</small></div> : <label className="support-reply-label">Reply to student<textarea rows={4} maxLength={5000} value={drafts[ticket.id]?.reply || ''} onChange={event => setDrafts(current => ({ ...current, [ticket.id]: { ...current[ticket.id], reply: event.target.value } }))} placeholder="Write a response that will also be emailed"/></label>}
      <div className="support-actions"><button className="primary-button" type="button" disabled={busy === ticket.id} onClick={() => void save(ticket)}>{busy === ticket.id ? 'Saving…' : 'Save changes'}</button>{ticket.reply && !ticket.reply_sent_at && <button className="secondary-button" type="button" disabled={busy === ticket.id} onClick={() => void save(ticket, true)}>Retry email</button>}</div>
    </article>)}
  </div></AppShell>;
}
