'use client';

import { useCallback, useEffect, useState } from 'react';
import { Scale } from 'lucide-react';
import { SignInLink } from '@/components/shell-context';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { Empty, Problem, useTitle } from '@/components/ui';
import { api, ApiError, live, reason, send } from '@/lib/client';
import { fullDate } from '@/lib/format';
import type { Decision } from '@/lib/types';

const done: Record<Decision['action'], string> = { suspended: 'Your account was suspended', banned: 'Your account was closed', cleared: 'Your profile was cleared', hidden: 'Your video was hidden', removed: 'Your video was removed', closed: 'Your playlist was closed', deleted: 'Your comment was deleted' };
const answers = { open: 'Waiting for an answer', granted: 'Accepted', refused: 'Not accepted' };

function Row({ item, onChange }: { item: Decision; onChange: (item: Decision) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = `appeal-${item.about}`;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { onChange(await send('/api/v1/appeals', 'POST', { about: item.about, text: text.trim() })); }
    catch (cause) { setError(reason(cause, 'Your appeal was not sent. Try again.')); }
    finally { setBusy(false); }
  }
  return <li className="decision"><h2>{done[item.action]}{item.title && `: ${item.title}`}</h2>
    <p className="muted">{fullDate(item.at)}{item.rule_text && ` · Rule: ${item.rule_text}`}{!item.open && ' · No longer in force'}</p>
    {item.appeal ? <div className="appeal-said"><p><b>{answers[item.appeal.state]}</b></p><p>Your appeal of {fullDate(item.appeal.at)}: {item.appeal.text}</p>{item.appeal.answer && <p>Answer: {item.appeal.answer}</p>}</div>
      : !open ? <button type="button" className="secondary-button" onClick={() => setOpen(true)}>Appeal</button>
      : <form className="stack-form" onSubmit={submit}><label htmlFor={field}>Why should we look at it again?</label>
        <textarea id={field} autoFocus required minLength={10} maxLength={1000} rows={4} value={text} onChange={event => setText(event.target.value)}/>
        <small className="muted">You can appeal each decision once. Another member of staff decides, not the one who decided first.</small>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="rules-actions"><button type="button" className="secondary-button" onClick={() => setOpen(false)}>Cancel</button><button className="primary-button" disabled={busy || text.trim().length < 10}>{busy ? 'Sending…' : 'Send appeal'}</button></div></form>}
  </li>;
}

function Appeal() {
  const [list, setList] = useState<Decision[] | null>(null);
  const [error, setError] = useState<{ text: string; out: boolean } | null>(null);
  const read = useCallback(() => { setError(null); api('/api/v1/appeals').then(data => setList(data.items)).catch(cause => setError({ text: reason(cause, 'Check your connection and try again.'), out: cause instanceof ApiError && cause.status === 401 })); }, []);
  useEffect(read, [read]);
  return <div className="form-page appeal-page"><h1 className="page-title">Decisions and appeals</h1>
    <p className="muted">What the staff of ATLAS decided about your account, videos, playlists and comments. If you think a decision is wrong, ask for a second look.</p>
    {error?.out ? <Empty icon={<Scale size={28}/>} title="Sign in to see decisions" text="This also works when your account is closed: sign in with your password, then open this page."><SignInLink className="primary-button">Sign in</SignInLink></Empty>
      : error ? <Problem text={error.text} onRetry={read}/> : !list ? <div className="skeleton block"/>
      : !list.length ? <Empty icon={<Scale size={28}/>} title="No decisions" text="Nobody took anything of yours down."/>
      : <ul className="decision-list">{list.map(item => <Row key={item.about + item.at} item={item} onChange={next => setList(now => now && now.map(other => other.about === next.about ? next : other))}/>)}</ul>}
  </div>;
}

export default function AppealPage() {
  useTitle('Decisions and appeals');
  return live ? <Appeal/> : <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
}
