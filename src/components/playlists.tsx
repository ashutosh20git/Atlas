'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Search } from 'lucide-react';
import { api, reason, send } from '@/lib/client';
import { count } from '@/lib/format';
import { kindNames, levels } from '@/lib/knowledge';
import type { Level, ListKind, Playlist, PlaylistVisibility, Video } from '@/lib/types';
import { AudienceSelect } from './fields';
import { TopicPicker } from './knowledge';
import { Modal } from './ui';
import { Thumb } from './VideoCard';

const kindHelp: Record<ListKind, string> = {
  playlist: 'Videos to watch one after another. It stays on your channel.',
  collection: 'Good videos on one subject. When it is public, everyone finds it in Knowledge.',
  path: 'Videos in the order in which to learn. When it is public, everyone finds it in Knowledge.',
};

/** Creates a playlist, or edits the one it is given. */
export function PlaylistDialog({ open, list, kind: first = 'playlist', onClose, onSaved }: { open: boolean; list?: Playlist; kind?: ListKind; onClose: () => void; onSaved: (list: Playlist) => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<PlaylistVisibility>('public');
  const [kind, setKind] = useState<ListKind>('playlist');
  const [topics, setTopics] = useState<string[]>([]);
  const [level, setLevel] = useState<Level | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setTitle(list?.title || ''); setDescription(list?.description || ''); setVisibility(list?.visibility || 'public'); setError('');
    setKind(list?.kind || (list ? 'playlist' : first)); setTopics(list?.topics || []); setLevel(list?.level || '');
    // Only opening the dialog fills it, so a refresh behind it does not undo what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    // The upload form can hold this dialog, and must not be sent with it.
    event.stopPropagation();
    setBusy(true); setError('');
    try { onSaved((await send(list ? `/api/playlists/${list.id}` : '/api/playlists', list ? 'PATCH' : 'POST', { title, description, visibility, kind, topics, level: kind === 'path' && level || null })).playlist); onClose(); }
    catch (cause) { setError(reason(cause, 'The playlist was not saved. Try again.')); }
    finally { setBusy(false); }
  }
  const what = kindNames[kind].toLowerCase();
  return <Modal open={open} onClose={onClose} title={`${list ? 'Edit' : 'New'} ${what}`}><form className="stack-form" onSubmit={submit}>
    <label htmlFor="playlist-kind">What is it?</label>
    <select id="playlist-kind" value={kind} onChange={event => setKind(event.target.value as ListKind)} aria-describedby="playlist-kind-help"><option value="playlist">Playlist</option><option value="collection">Collection</option><option value="path">Learning path</option></select>
    <p id="playlist-kind-help" className="muted field-help">{kindHelp[kind]}</p>
    <label htmlFor="playlist-title">Name</label>
    <input id="playlist-title" autoFocus required maxLength={80} value={title} onChange={event => setTitle(event.target.value)} placeholder={`Name your ${what}`}/>
    <label htmlFor="playlist-about">Description</label>
    <textarea id="playlist-about" rows={3} maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} placeholder="What is it about?"/>
    {kind !== 'playlist' && <TopicPicker value={topics} onChange={setTopics}/>}
    {kind === 'path' && <><label htmlFor="playlist-level">Level</label><select id="playlist-level" value={level} onChange={event => setLevel(event.target.value as Level | '')}><option value="">Any level</option>{Object.entries(levels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></>}
    <AudienceSelect id="playlist-audience" value={visibility} onChange={setVisibility}/>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={busy || !title.trim()}>{busy ? 'Saving…' : list ? 'Save' : `Create ${what}`}</button>
  </form></Modal>;
}

const inLink = /\/watch\/([a-f0-9-]{36})/;

/** Picks videos for a playlist: your own first, then anything on Atlas by search or link. */
export function AddVideosDialog({ open, list, has, onClose, onAdded }: { open: boolean; list: Playlist; has: Set<string>; onClose: () => void; onAdded: (added: number) => void }) {
  const [term, setTerm] = useState('');
  const [own, setOwn] = useState<Video[] | null>(null);
  const [found, setFound] = useState<Video[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const query = term.trim();

  useEffect(() => {
    if (!open) return;
    let active = true;
    setTerm(''); setPicked([]); setError(''); setOwn(null);
    api('/api/mine').then(data => { if (active) setOwn(data.videos.filter((video: Video) => ['ready', 'processing'].includes(video.status))); })
      .catch(cause => { if (active) { setOwn([]); setError(reason(cause, 'Your videos did not load. You can still search.')); } });
    return () => { active = false; };
  }, [open]);
  useEffect(() => {
    setFound(null);
    if (!query) return;
    let active = true;
    const link = inLink.exec(query)?.[1];
    const timer = window.setTimeout(() => {
      (link ? api(`/api/videos/${link}`).then(data => [data.video]) : api(`/api/videos?q=${encodeURIComponent(query)}&limit=24`).then(data => data.videos))
        .then(videos => { if (active) { setFound(videos); setError(''); } })
        .catch(cause => { if (active) { setFound([]); setError(reason(cause, 'The search did not work. Try again.')); } });
    }, link ? 0 : 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);

  const shown = query ? found : own;
  async function add() {
    setBusy(true); setError('');
    try { await send(`/api/playlists/${list.id}`, 'POST', { videos: picked }); onAdded(picked.length); onClose(); }
    catch (cause) { setError(reason(cause, 'The videos were not added. Try again.')); }
    finally { setBusy(false); }
  }
  return <Modal open={open} onClose={onClose} title="Add videos" className="picker">
    <div className="input-with-icon"><Search size={18}/><input type="search" aria-label="Search videos or paste a link" placeholder="Search videos or paste a link" value={term} onChange={event => setTerm(event.target.value)}/></div>
    <h3>{query ? 'Results' : 'Your videos'}</h3>
    <div className="picker-list" aria-busy={!shown}>
      {!shown && [1, 2, 3].map(i => <div key={i} className="skeleton line"/>)}
      {shown && !shown.length && <p className="muted">{query ? 'No videos found. Try other words.' : 'You have no videos yet. Search for videos from other creators.'}</p>}
      {shown?.map(video => {
        const inside = has.has(video.id);
        const on = inside || picked.includes(video.id);
        return <button key={video.id} type="button" role="checkbox" aria-checked={on} disabled={inside} onClick={() => setPicked(now => now.includes(video.id) ? now.filter(id => id !== video.id) : [...now, video.id])}>
          <Thumb video={video}/><span><strong>{video.title}</strong><small>{inside ? 'Already in this playlist' : video.status === 'processing' ? 'Still processing' : `${video.uploader_name} · ${count(Number(video.view_count || 0), 'view')}`}</small></span><i className="tick">{on && <Check size={16}/>}</i>
        </button>;
      })}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="rules-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
      <button type="button" className="primary-button" disabled={busy || !picked.length} onClick={() => void add()}>{busy ? 'Adding…' : picked.length ? `Add ${count(picked.length, 'video')}` : 'Add videos'}</button></div>
  </Modal>;
}

/** The playlist for a new upload. It can make one on the spot. */
export function PlaylistSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [lists, setLists] = useState<Playlist[]>([]);
  const [making, setMaking] = useState(false);
  useEffect(() => { api('/api/playlists').then(data => setLists(data.playlists)).catch(() => {}); }, []);
  return <><label htmlFor="upload-playlist">Playlist</label>
    <select id="upload-playlist" value={lists.some(list => list.id === value) ? value : ''} onChange={event => { if (event.target.value === 'new') setMaking(true); else onChange(event.target.value); }}>
      <option value="">None</option>
      {lists.map(list => <option key={list.id} value={list.id}>{list.title}</option>)}
      <option value="new">+ New playlist…</option>
    </select>
    {createPortal(<PlaylistDialog open={making} onClose={() => setMaking(false)} onSaved={list => { setLists(now => [list, ...now]); onChange(list.id); }}/>, document.body)}</>;
}

/** A few words on why a video is in the list, and what to look for. */
export function NoteDialog({ list, video, onClose, onSaved }: { list: string; video: Video | null; onClose: () => void; onSaved: (video: string, note: string) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (video) { setText(video.note || ''); setError(''); } }, [video]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await send(`/api/playlists/${list}`, 'PATCH', { notes: [{ video: video!.id, text: text.trim() }] }); onSaved(video!.id, text.trim()); onClose(); }
    catch (cause) { setError(reason(cause, 'The note was not saved. Try again.')); }
    finally { setBusy(false); }
  }
  return <Modal open={!!video} onClose={onClose} title="Note"><form className="stack-form" onSubmit={submit}>
    <label htmlFor="note-text">What should people learn from “{video?.title}”?</label>
    <textarea id="note-text" autoFocus rows={3} maxLength={200} value={text} onChange={event => setText(event.target.value)}/>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save note'}</button>
  </form></Modal>;
}
