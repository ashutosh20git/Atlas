'use client';

import { useEffect, useState } from 'react';
import { Check, Clock, Copy, Plus, Share2 } from 'lucide-react';
import { api, reason, send } from '@/lib/client';
import { clock } from '@/lib/format';
import type { Playlist, PlaylistVisibility, Video } from '@/lib/types';
import { audiences, AudienceSelect, PasswordField } from './fields';
import type { ReportTarget, Toast } from './shell-context';
import { Modal } from './ui';

type Toaster = (toast: string | Toast) => void;

export function SaveDialog({ video, onClose, toast }: { video: Pick<Video, 'id' | 'title'> | null; onClose: () => void; toast: Toaster }) {
  const [later, setLater] = useState(false);
  const [lists, setLists] = useState<Playlist[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState<PlaylistVisibility>('private');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!video) return;
    let active = true;
    setLists(null); setAdding(false); setTitle(''); setVisibility('private'); setError(''); setLater(false);
    Promise.all([api(`/api/videos/${video.id}`), api(`/api/playlists?video=${video.id}`)])
      .then(([one, all]) => { if (active) { setLater(!!one.viewer?.later); setLists(all.playlists); } })
      .catch(cause => { if (active) setError(reason(cause, 'Your lists did not load. Close this and try again.')); });
    return () => { active = false; };
  }, [video]);

  async function toggleLater() {
    const on = !later;
    setLater(on);
    try { await send(`/api/library/later/${video!.id}`, on ? 'POST' : 'DELETE'); toast(on ? 'Saved to Watch later' : 'Removed from Watch later'); }
    catch (cause) { setLater(!on); setError(reason(cause, 'Could not save this video.')); }
  }
  async function toggle(list: Playlist) {
    const on = !list.has;
    const mark = (has: boolean) => setLists(all => all && all.map(item => item.id === list.id ? { ...item, has } : item));
    mark(on);
    try { await send(`/api/playlists/${list.id}/${video!.id}`, on ? 'POST' : 'DELETE'); toast(on ? `Added to ${list.title}` : `Removed from ${list.title}`); }
    catch (cause) { mark(!on); setError(reason(cause, 'Could not update the playlist.')); }
  }
  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const { playlist } = await send('/api/playlists', 'POST', { title, visibility, videos: [video!.id] });
      toast(`Added to ${playlist.title}`);
      onClose();
    } catch (cause) { setError(reason(cause, 'Could not create the playlist.')); }
    finally { setBusy(false); }
  }

  return <Modal open={!!video} onClose={onClose} title="Save video">
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="pick-list" aria-busy={!lists}>
      <button type="button" role="checkbox" aria-checked={later} disabled={!lists} onClick={() => void toggleLater()}><Clock size={18}/><span>Watch later</span><i className="tick">{later && <Check size={16}/>}</i></button>
      {!lists && !error && <div className="skeleton line"/>}
      {lists?.map(list => { const Audience = audiences[list.visibility].icon; return <button type="button" role="checkbox" aria-checked={!!list.has} key={list.id} onClick={() => void toggle(list)}>
        <Audience size={18}/><span>{list.title}</span><i className="tick">{list.has && <Check size={16}/>}</i>
      </button>; })}
    </div>
    {adding ? <form className="stack-form" onSubmit={create}>
      <label htmlFor="playlist-name">Playlist name</label>
      <input id="playlist-name" autoFocus required maxLength={80} value={title} onChange={event => setTitle(event.target.value)}/>
      <AudienceSelect id="playlist-who" value={visibility} onChange={setVisibility}/>
      <button className="primary-button" disabled={busy || !title.trim()}>Create playlist</button>
    </form> : <button type="button" className="secondary-button full" onClick={() => setAdding(true)}><Plus size={17}/> New playlist</button>}
  </Modal>;
}

export type ShareTarget = { kind: 'video' | 'playlist' | 'channel'; path: string; title: string; time?: () => number };

export function ShareDialog({ target, onClose }: { target: ShareTarget | null; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [timed, setTimed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (target) { setAt(Math.floor(target.time?.() || 0)); setTimed(false); setCopied(false); } }, [target]);
  if (typeof window === 'undefined') return null;
  const kind = target?.kind || 'video';
  const link = target ? `${location.origin}${target.path}${timed ? `?t=${at}` : ''}` : '';
  async function copy() {
    try { await navigator.clipboard.writeText(link); }
    catch { document.querySelector<HTMLInputElement>('.share-link input')?.select(); document.execCommand('copy'); }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }
  return <Modal open={!!target} onClose={onClose} title={`Share ${kind}`}>
    <div className="share-link"><input readOnly aria-label={`${kind[0].toUpperCase()}${kind.slice(1)} link`} value={link} onFocus={event => event.target.select()}/>
      <button type="button" className={`primary-button ${copied ? 'done' : ''}`} onClick={() => void copy()}>{copied ? <Check size={17}/> : <Copy size={17}/>}<span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span></button></div>
    {at > 0 && <label className="check-row"><input type="checkbox" checked={timed} onChange={event => setTimed(event.target.checked)}/> Start at {clock(at)}</label>}
    {'share' in navigator && <button type="button" className="secondary-button full" onClick={() => void navigator.share({ title: target?.title, url: link }).catch(() => {})}><Share2 size={17}/> Share with an app</button>}
  </Modal>;
}

export type StaffQuestion = {
  title: string; text: string; yes: string;
  /** Asks for a reason. It is kept in the staff record. "optional" lets it stay empty, "answer" is a text for the person. */
  reason?: boolean | 'optional' | 'answer';
  /** Asks which rule was broken, with a first choice. The person sees it. */
  rule?: string | true;
  /** Asks for the staff member's own password again. */
  password?: boolean;
  run: (given: { reason?: string; rule?: string; password?: string }) => Promise<void>;
};

/** A staff decision. It stays open with a message when the server refuses it. */
export function StaffDialog({ question, onClose }: { question: StaffQuestion | null; onClose: () => void }) {
  const [shown, setShown] = useState<StaffQuestion | null>(null);
  const [why, setWhy] = useState('');
  const [rule, setRule] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (question) { setShown(question); setWhy(''); setError(''); setRule(typeof question.rule === 'string' && question.rule in reportReasons ? question.rule : ''); } setPassword(''); }, [question]);
  if (!shown) return null;
  const needed = !!shown.reason && shown.reason !== 'optional';
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await shown!.run({ ...(shown!.reason && why.trim() ? { reason: why.trim() } : {}), ...(shown!.rule ? { rule } : {}), ...(shown!.password ? { password } : {}) }); onClose(); }
    catch (cause) { setError(reason(cause, 'This did not work. Try again.')); }
    finally { setBusy(false); }
  }
  return <Modal open={!!question} onClose={onClose} title={shown.title}>
    <form className="stack-form" onSubmit={submit}>
      <p>{shown.text}</p>
      {shown.rule && <><label htmlFor="staff-rule">Which rule?</label>
        <select id="staff-rule" data-first required value={rule} onChange={event => setRule(event.target.value)} aria-describedby="staff-rule-help"><option value="">Choose a rule</option>{Object.entries(reportReasons).map(([key, text]) => <option key={key} value={key}>{key === 'other' ? 'Breaks another rule' : text}</option>)}</select>
        <small id="staff-rule-help" className="muted">The person sees the rule and can appeal. They do not see who decided.</small></>}
      {shown.reason && <><label htmlFor="staff-reason">{shown.reason === 'answer' ? 'Answer' : shown.reason === 'optional' ? 'Reason (optional)' : 'Reason'}</label>
        <textarea id="staff-reason" data-first={!shown.rule || undefined} required={needed} minLength={3} maxLength={500} rows={3} value={why} onChange={event => setWhy(event.target.value)} aria-describedby="staff-reason-help"/>
        <small id="staff-reason-help" className="muted">{shown.reason === 'answer' ? 'The person reads this. It is also saved in the staff record.' : 'Saved in the staff record. The creator does not see it.'}</small></>}
      {shown.password && <><label htmlFor="staff-password">Your password</label>
        <PasswordField id="staff-password" data-first={(!shown.reason && !shown.rule) || undefined} required autoComplete="current-password" value={password} onChange={setPassword}/></>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="rules-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
        <button className="primary-button" disabled={busy || (needed && why.trim().length < 3) || (shown.rule && !rule) || (shown.password && !password)}>{busy ? 'Saving…' : shown.yes}</button></div>
    </form>
  </Modal>;
}

export const reportReasons: Record<string, string> = { fake: 'Pretends to be someone else', spam: 'Spam or misleading', harmful: 'Harmful or dangerous', abuse: 'Harassment or abuse', untrue: 'Says something false about its origin or sources', rights: 'Uses someone else’s work', private: 'Shows private information', other: 'Something else' };

export function ReportDialog({ target, onClose, toast }: { target: ReportTarget | null; onClose: () => void; toast: Toaster }) {
  const [choice, setChoice] = useState('');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (target) { setChoice(''); setDetail(''); setError(''); } }, [target]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { const { repeat } = await send('/api/reports', 'POST', { ...target, reason: choice, detail }); onClose(); toast(repeat ? 'You already reported this. A moderator will look at it.' : 'Report sent. A moderator will look at it.'); }
    catch (cause) { setError(reason(cause, 'The report was not sent. Try again.')); }
    finally { setBusy(false); }
  }
  const account = !!target && 'profile' in target;
  return <Modal open={!!target} onClose={onClose} title={account ? 'Report account' : target && 'playlist' in target ? 'Report playlist' : target?.comment ? 'Report comment' : 'Report video'}>
    <form className="stack-form" onSubmit={submit}>
      <fieldset className="radio-list"><legend className="visually-hidden">Reason</legend>
        {Object.entries(reportReasons).filter(([key]) => account || key !== 'fake').map(([key, text]) => <label key={key}><input type="radio" name="reason" value={key} checked={choice === key} onChange={() => setChoice(key)}/> {text}</label>)}
      </fieldset>
      <label htmlFor="report-detail">Details (optional)</label>
      <textarea id="report-detail" rows={3} maxLength={500} value={detail} onChange={event => setDetail(event.target.value)}/>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" disabled={!choice || busy}>{busy ? 'Sending…' : 'Send report'}</button>
    </form>
  </Modal>;
}
