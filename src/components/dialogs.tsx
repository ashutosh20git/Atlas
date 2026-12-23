'use client';

import { useEffect, useState } from 'react';
import { Check, Clock, Copy, ListVideo, Lock, Plus, Share2 } from 'lucide-react';
import { api, reason, send } from '@/lib/client';
import { clock } from '@/lib/format';
import type { Playlist, Video } from '@/lib/types';
import type { ReportTarget, Toast } from './shell-context';
import { Modal } from './ui';

type Toaster = (toast: string | Toast) => void;

export function SaveDialog({ video, onClose, toast }: { video: Pick<Video, 'id' | 'title'> | null; onClose: () => void; toast: Toaster }) {
  const [later, setLater] = useState(false);
  const [lists, setLists] = useState<Playlist[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!video) return;
    let active = true;
    setLists(null); setAdding(false); setTitle(''); setShared(false); setError(''); setLater(false);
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
      const { playlist } = await send('/api/playlists', 'POST', { title, visibility: shared ? 'public' : 'private' });
      await send(`/api/playlists/${playlist.id}/${video!.id}`, 'POST');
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
      {lists?.map(list => <button type="button" role="checkbox" aria-checked={!!list.has} key={list.id} onClick={() => void toggle(list)}>
        {list.visibility === 'private' ? <Lock size={18}/> : <ListVideo size={18}/>}<span>{list.title}</span><i className="tick">{list.has && <Check size={16}/>}</i>
      </button>)}
    </div>
    {adding ? <form className="stack-form" onSubmit={create}>
      <label htmlFor="playlist-name">Playlist name</label>
      <input id="playlist-name" autoFocus required maxLength={80} value={title} onChange={event => setTitle(event.target.value)}/>
      <label className="check-row"><input type="checkbox" checked={shared} onChange={event => setShared(event.target.checked)}/> Show it on my channel</label>
      <button className="primary-button" disabled={busy || !title.trim()}>Create playlist</button>
    </form> : <button type="button" className="secondary-button full" onClick={() => setAdding(true)}><Plus size={17}/> New playlist</button>}
  </Modal>;
}

export function ShareDialog({ target, onClose }: { target: { video: Pick<Video, 'id' | 'title'>; time?: () => number } | null; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [timed, setTimed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (target) { setAt(Math.floor(target.time?.() || 0)); setTimed(false); setCopied(false); } }, [target]);
  if (typeof window === 'undefined') return null;
  const link = target ? `${location.origin}/watch/${target.video.id}${timed ? `?t=${at}` : ''}` : '';
  async function copy() {
    try { await navigator.clipboard.writeText(link); }
    catch { document.querySelector<HTMLInputElement>('.share-link input')?.select(); document.execCommand('copy'); }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }
  return <Modal open={!!target} onClose={onClose} title="Share video">
    <div className="share-link"><input readOnly aria-label="Video link" value={link} onFocus={event => event.target.select()}/>
      <button type="button" className={`primary-button ${copied ? 'done' : ''}`} onClick={() => void copy()}>{copied ? <Check size={17}/> : <Copy size={17}/>}<span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span></button></div>
    {at > 0 && <label className="check-row"><input type="checkbox" checked={timed} onChange={event => setTimed(event.target.checked)}/> Start at {clock(at)}</label>}
    {'share' in navigator && <button type="button" className="secondary-button full" onClick={() => void navigator.share({ title: target?.video.title, url: link }).catch(() => {})}><Share2 size={17}/> Share with an app</button>}
  </Modal>;
}

const reasons = { spam: 'Spam or misleading', harmful: 'Harmful or dangerous', rights: 'Uses someone else’s work', private: 'Shows private information', other: 'Something else' };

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
  return <Modal open={!!target} onClose={onClose} title={target?.comment ? 'Report comment' : 'Report video'}>
    <form className="stack-form" onSubmit={submit}>
      <fieldset className="radio-list"><legend className="visually-hidden">Reason</legend>
        {Object.entries(reasons).map(([key, text]) => <label key={key}><input type="radio" name="reason" value={key} checked={choice === key} onChange={() => setChoice(key)}/> {text}</label>)}
      </fieldset>
      <label htmlFor="report-detail">Details (optional)</label>
      <textarea id="report-detail" rows={3} maxLength={500} value={detail} onChange={event => setDetail(event.target.value)}/>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" disabled={!choice || busy}>{busy ? 'Sending…' : 'Send report'}</button>
    </form>
  </Modal>;
}
