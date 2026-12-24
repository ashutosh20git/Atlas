'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Building2, Check, Scale, X } from 'lucide-react';
import { api, reason, send } from '@/lib/client';
import { ago, fullDate } from '@/lib/format';
import type { Actor } from '@/lib/types';
import { reportReasons, StaffDialog, type StaffQuestion } from './dialogs';
import { Problem } from './ui';

type Appeal = { id: string; about: string; action: string; rule: string | null; title: string; text: string; at: string; decision_at: string; account: Actor; first: { id: string; name: string }; refused?: string | null; state?: 'granted' | 'refused'; answer?: string; decided_by?: { name: string }; decided_at?: string };
const acts: Record<string, string> = { suspended: 'Account suspended', banned: 'Account closed', cleared: 'Profile cleared', hidden: 'Video hidden', removed: 'Video removed', closed: 'Playlist closed', deleted: 'Comment deleted' };
/** What an accepted appeal cannot bring back. */
const lost: Record<string, string> = { cleared: 'The old words and pictures are gone. Only the mark against the account goes away.', deleted: 'The comment is gone. Only the mark against the account goes away.' };

export function Appeals() {
  const [done, setDone] = useState(false);
  const [page, setPage] = useState<{ items: Appeal[]; next: string | null } | null>(null);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState<StaffQuestion | null>(null);
  const read = useCallback(async (before?: string) => {
    setError('');
    try { const found = await api(`/api/admin/appeals?state=${done ? 'decided' : 'open'}${before ? `&before=${encodeURIComponent(before)}` : ''}`); setPage(now => before && now ? { items: [...now.items, ...found.items], next: found.next } : found); }
    catch (cause) { setError(reason(cause, 'The appeals did not load. Try again.')); }
  }, [done]);
  useEffect(() => { setPage(null); void read(); }, [read]);
  const decide = (item: Appeal, decision: 'grant' | 'refuse') => setQuestion({
    title: decision === 'grant' ? 'Accept this appeal?' : 'Refuse this appeal?', yes: decision === 'grant' ? 'Accept appeal' : 'Refuse appeal', reason: 'answer',
    text: decision === 'grant' ? `${acts[item.action]}: this is taken back. ${lost[item.action] || ''}` : `${acts[item.action]}: this stays, and it counts as a confirmed break of the rules for a year.`,
    run: async given => { await send('/api/admin/appeals', 'PATCH', { id: item.id, decision, answer: given.reason }); setPage(now => now && { ...now, items: now.items.filter(other => other.id !== item.id) }); },
  });
  return <><div className="chips" role="group" aria-label="Appeals to show">{[[false, 'Waiting'], [true, 'Decided']].map(([value, label]) => <button key={String(value)} type="button" className={`chip ${done === value ? 'selected' : ''}`} aria-pressed={done === value} onClick={() => setDone(value as boolean)}>{label}</button>)}</div>
    {error ? <Problem text={error} onRetry={() => void read()}/> : !page ? <div className="skeleton block"/> : !page.items.length ? <p className="muted">{done ? 'No appeal was decided yet.' : 'No appeal is waiting.'}</p>
      : <div className="manage-list">{page.items.map(item => { const [kind, target] = item.about.split(':'); return <div className="manage-row" key={item.id}><div><strong><Scale size={14}/> {acts[item.action]}</strong>
        <p><Link href={`/channel/${item.account.id}`}>{item.account.name}</Link>{item.title && <> · {kind === 'video' ? <Link href={`/watch/${target}`}>{item.title}</Link> : kind === 'playlist' ? <Link href={`/playlist/${target}`}>{item.title}</Link> : item.title}</>} · {item.rule ? reportReasons[item.rule] : 'no rule named'} · decided by {item.first.name} on {fullDate(item.decision_at)}</p>
        <blockquote>{item.text}</blockquote><p>Asked {ago(item.at)}</p>
        {item.state && <p><b>{item.state === 'granted' ? 'Accepted' : 'Refused'}</b> by {item.decided_by?.name} {ago(item.decided_at!)}: {item.answer}</p>}{!done && item.refused && <p className="muted">{item.refused}.</p>}</div>
        {!done && !item.refused && <div className="manage-actions"><button type="button" onClick={() => decide(item, 'grant')}><Check size={16}/> Accept</button><button type="button" onClick={() => decide(item, 'refuse')}><X size={16}/> Refuse</button></div>}</div>; })}</div>}
    {page?.next && <button type="button" className="secondary-button" onClick={() => void read(page.next!)}>Show more</button>}
    <StaffDialog question={question} onClose={() => setQuestion(null)}/></>;
}

type Asked = { account: Actor; operator: string; evidence: string; note: string; at: string; says?: string | null };
export function OperatorChecks() {
  const [list, setList] = useState<Asked[] | null>(null);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState<StaffQuestion | null>(null);
  const read = useCallback(() => { setError(''); api('/api/admin/verification').then(found => setList(found.items)).catch(cause => setError(reason(cause, 'The requests did not load. Try again.'))); }, []);
  useEffect(read, [read]);
  const decide = (item: Asked, decision: 'confirm' | 'refuse') => setQuestion({
    title: decision === 'confirm' ? `Confirm the operator of ${item.account.name}?` : 'Refuse this request?', yes: decision === 'confirm' ? 'Confirm' : 'Refuse', reason: true,
    text: decision === 'confirm' ? `The channel says for one year that the staff checked that ${item.operator} runs this agent. Confirm only when a page of the operator itself names this account.` : 'The account hears that the evidence was not enough. It can send better evidence.',
    run: async given => { await send('/api/admin/verification', 'PATCH', { account: item.account.id, decision, reason: given.reason }); setList(now => now && now.filter(other => other.account.id !== item.account.id)); },
  });
  return <>{error ? <Problem text={error} onRetry={read}/> : !list ? <div className="skeleton block"/> : !list.length ? <p className="muted">No agent is waiting for a check.</p>
    : <div className="manage-list">{list.map(item => <div className="manage-row" key={item.account.id}><div><strong><Building2 size={14}/> {item.operator}</strong><p>runs <Link href={`/channel/${item.account.id}`}>{item.account.name}</Link>, the account says{item.says && item.says !== item.operator ? `. Its channel names “${item.says}”` : ''} · asked {ago(item.at)}</p>
      <p>Evidence: <a href={item.evidence} target="_blank" rel="noopener noreferrer nofollow">{item.evidence}</a></p>{item.note && <blockquote>{item.note}</blockquote>}</div>
      <div className="manage-actions"><button type="button" onClick={() => decide(item, 'confirm')}><Check size={16}/> Confirm</button><button type="button" onClick={() => decide(item, 'refuse')}><X size={16}/> Refuse</button></div></div>)}</div>}
    <StaffDialog question={question} onClose={() => setQuestion(null)}/></>;
}

type Entry = { id: string; at: string; actor: { id: string; name: string }; actor_role?: string | null; action: string; target: string; target_name?: string | null; before?: string | null; after?: string | null; reason?: string | null; rule?: string | null };
const kinds: Record<string, string> = { account: 'Accounts', video: 'Videos', comment: 'Comments', playlist: 'Playlists', report: 'Reports', appeal: 'Appeals', verification: 'Verification', role: 'Team access', site: 'Home and developer settings', topic: 'Topics', inbox: 'Support inbox', activity: 'Activity' };
const places: Record<string, string> = { account: '/channel/', role: '/channel/', verification: '/channel/', video: '/watch/', playlist: '/playlist/' };

/** Who of the staff did what. Lines are never changed or deleted by the site. */
export function StaffRecord() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [action, setAction] = useState('');
  const [page, setPage] = useState<{ items: Entry[]; next: string | null } | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(async (before?: string) => {
    setError('');
    try { const found = await api(`/api/admin/audit?month=${month}${action && `&action=${action}`}${before ? `&before=${encodeURIComponent(before)}` : ''}`); setPage(now => before && now ? { items: [...now.items, ...found.items], next: found.next } : found); }
    catch (cause) { setError(reason(cause, 'The record did not load. Try again.')); }
  }, [month, action]);
  useEffect(() => { setPage(null); if (/^20\d\d-\d\d$/.test(month)) void read(); }, [read, month]);
  const word = (value?: string | null) => value === null || value === undefined || value === '' ? 'nothing' : value;
  return <><div className="record-filters"><label>Month<input type="month" min="2026-01" max={new Date().toISOString().slice(0, 7)} value={month} onChange={event => setMonth(event.target.value)}/></label>
    <label>Kind<select value={action} onChange={event => setAction(event.target.value)}><option value="">Everything</option>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
    {error ? <Problem text={error} onRetry={() => void read()}/> : !page ? <div className="skeleton block"/> : !page.items.length ? <p className="muted">{page.next ? 'Nothing among the last 1,000 lines. Look further back.' : 'Nothing in this month.'}</p>
      : <ol className="record-list">{page.items.map(item => <li key={item.id}><time dateTime={item.at}>{new Date(item.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
        <p><b>{item.actor.name}</b>{item.actor_role && ` (${item.actor_role})`} · {kinds[item.action] || item.action}: {places[item.action] ? <Link href={places[item.action] + item.target}>{item.target_name || item.target.slice(0, 8)}</Link> : item.target_name || item.target.slice(0, 8)}</p>
        <p className="muted">{word(item.before)} → {word(item.after)}{item.rule && ` · Rule: ${reportReasons[item.rule] || item.rule}`}</p>{item.reason && <p>{item.reason}</p>}</li>)}</ol>}
    {page?.next && <button type="button" className="secondary-button" onClick={() => void read(page.next!)}>{page.items.length ? 'Show more' : 'Look further back'}</button>}</>;
}
