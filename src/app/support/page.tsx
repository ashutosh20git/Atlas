'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LifeBuoy, Send } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { api, ApiError } from '@/lib/client';
import type { SupportTicket } from '@/lib/support';

const statusLabel = { open: 'Open', in_review: 'In review', assigned: 'Assigned', resolved: 'Resolved' };

export default function SupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => {
    api('/api/support').then(data => setTickets(data.tickets)).catch(cause => {
      setSignedOut(cause instanceof ApiError && cause.status === 401);
      setError(cause instanceof Error ? cause.message : 'Could not load tickets');
    }).finally(() => setLoading(false));
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const data = await api('/api/support', { method: 'POST', body: JSON.stringify({ subject, description }) });
      setTickets(current => [data.ticket, ...current]); setSubject(''); setDescription('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not create ticket'); }
    finally { setBusy(false); }
  }
  return <AppShell search={false}><div className="support-page">
    <div className="page-heading"><div className="eyebrow">HELP & SUPPORT</div><h1><LifeBuoy size={28}/> Support</h1><p>Tell us what you need. You can track your request and read the moderator&apos;s reply here.</p></div>
    {signedOut ? <div className="gate"><h2>Sign in to contact support</h2><p>Use your verified campus account to submit and track requests.</p><Link className="primary-button" href="/signin">Sign in</Link></div> : <>
      <form className="form-section support-form" onSubmit={submit}>
        <h2>New request</h2><p className="muted">A Jira ticket is created when you submit this form.</p>
        <label htmlFor="support-subject">Subject</label><input id="support-subject" value={subject} onChange={event => setSubject(event.target.value)} minLength={3} maxLength={120} required placeholder="Briefly describe your request"/>
        <label htmlFor="support-description">Details</label><textarea id="support-description" value={description} onChange={event => setDescription(event.target.value)} minLength={10} maxLength={5000} required rows={6} placeholder="What happened, or what do you need help with?"/>
        <button className="primary-button" disabled={busy || loading} type="submit"><Send size={16}/>{busy ? 'Submitting…' : 'Submit request'}</button>
      </form>
      {error && <div className="form-error" role="alert">{error}</div>}
      <section className="support-history"><h2>Your tickets</h2>{loading ? <p className="muted">Loading tickets…</p> : tickets.length === 0 ? <p className="muted">No requests yet.</p> : tickets.map(ticket => <article className="support-ticket" key={ticket.id}>
        <div className="support-ticket-head"><div><strong>{ticket.subject}</strong><small>{ticket.jira_key} · {new Date(ticket.created_at).toLocaleDateString()}</small></div><span className={`support-status status-${ticket.status}`}>{statusLabel[ticket.status]}</span></div>
        <p className="support-description">{ticket.description}</p>
        {ticket.assigned_team && <p className="muted">Assigned to {ticket.assigned_team}</p>}
        {ticket.reply && <div className="support-reply"><strong>Moderator reply</strong><p>{ticket.reply}</p><small>{ticket.reply_sent_at ? 'Sent by email' : 'Email delivery pending'}</small></div>}
      </article>)}</section>
    </>}
  </div></AppShell>;
}
