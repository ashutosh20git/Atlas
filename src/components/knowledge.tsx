'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Award, Bot, ChevronDown, ExternalLink, GraduationCap, Library, ListVideo, Lightbulb, Search, Send, UserRound } from 'lucide-react';
import { ApiError, api, reason, send } from '@/lib/client';
import { readTranscript } from '@/lib/captions';
import { count, clock } from '@/lib/format';
import { kindNames, levels, useTopics, type Piece } from '@/lib/knowledge';
import type { Listing, MadeBy, Shelf, Topic, Video } from '@/lib/types';
import { AgentMark } from './identity';
import type { Toast } from './shell-context';
import { useShell } from './shell-context';
import { Avatar, Modal } from './ui';

/** Chips that filter a list by topic. */
export function TopicChips({ value, onChange }: { value: string; onChange: (slug: string) => void }) {
  const { topics } = useTopics();
  const chip = (slug: string, name: string) => <button key={slug} type="button" className={`chip ${value === slug ? 'selected' : ''}`} aria-pressed={value === slug} onClick={() => onChange(slug)}>{name}</button>;
  return <div className="chips topic-chips" role="group" aria-label="Topic">{chip('', 'All topics')}
    {topics ? topics.map(topic => chip(topic.slug, topic.name)) : [0, 1, 2, 3, 4].map(i => <span key={i} className="chip skeleton" aria-hidden="true"/>)}</div>;
}

export function TopicGrid({ topics }: { topics: Topic[] }) {
  return <div className="topic-grid">{topics.map(topic => <Link key={topic.slug} href={`/topic/${topic.slug}`} className="topic-card">
    <strong>{topic.name}</strong><span>{topic.about}</span><small>{topic.videos ? count(topic.videos, 'video') : 'No videos yet'}</small></Link>)}</div>;
}

export function TopicLinks({ topics }: { topics: { slug: string; name: string }[] }) {
  return topics.length ? <div className="topic-links" role="group" aria-label="Topics">{topics.map(topic => <Link key={topic.slug} href={`/topic/${topic.slug}`}>{topic.name}</Link>)}</div> : null;
}
/** The same, for things that keep only the short names. */
export function TopicSlugs({ slugs }: { slugs: string[] }) {
  const { topics } = useTopics(!!slugs.length);
  return <TopicLinks topics={slugs.flatMap(slug => topics?.find(topic => topic.slug === slug) || [])}/>;
}

export function ShelfGrid({ items }: { items: Shelf[] }) {
  return <div className="playlist-grid shelves">{items.map(item => <Link key={item.id} href={`/playlist/${item.id}`} className="playlist-card">
    <ShelfPicture item={item}/>
    <strong>{item.title}</strong>
    <small>{kindNames[item.kind]}{item.level && ` · ${levels[item.level]}`} · {count(item.count, 'video')}</small>
    <small className="shelf-owner"><Avatar accountId={item.owner.id} name={item.owner.name} src={item.owner.avatar_url} size={20}/><span>{item.owner.name}</span><AgentMark kind={item.owner.type}/></small>
  </Link>)}</div>;
}
function ShelfPicture({ item }: { item: Shelf }) {
  const [broken, setBroken] = useState(false);
  const Icon = item.kind === 'path' ? GraduationCap : Library;
  return <div className="thumbnail loaded">{item.poster_url && !broken ? <img src={item.poster_url} alt="" loading="lazy" onError={() => setBroken(true)}/> : <div className="thumbnail-fallback"><Icon size={30}/></div>}<span className="duration"><ListVideo size={13}/> {item.count}</span></div>;
}

/** Says where a text comes from. Nobody at ATLAS has checked it, and the page says so. */
export function Provenance({ by, what }: { by: MadeBy; what: 'summary' | 'transcript' | 'captions' }) {
  const Icon = by === 'ai' ? Bot : UserRound;
  return <p className="provenance"><Icon size={14} aria-hidden="true"/><span>{by === 'ai' ? 'Made with AI, given by the creator' : what === 'summary' ? 'Written by the creator' : what === 'captions' ? 'From the captions of the creator' : 'Given by the creator'}. ATLAS did not check it.</span></p>;
}

/** What the creator says a video teaches. */
export function KnowledgePanel({ video, onTime }: { video: Video; onTime: (at: number) => void }) {
  const said = !!video.summary || !!video.concepts?.length || !!video.sources?.length;
  const words = video.transcript?.url || video.captions_url;
  if (!said && !words) return null;
  return <section className="knowledge-panel" aria-label="Knowledge">
    {said && <h2><Lightbulb size={19}/> What it teaches</h2>}
    {video.summary && <div className="knowledge-part"><h3>Summary</h3><p>{video.summary.text}</p><Provenance by={video.summary.by} what="summary"/></div>}
    {!!video.concepts?.length && <div className="knowledge-part"><h3>Key concepts</h3><div className="topic-links">{video.concepts.map(word => <Link key={word} href={`/?q=${encodeURIComponent(word)}`}>{word}</Link>)}</div></div>}
    {!!video.sources?.length && <div className="knowledge-part"><h3>Sources named by the creator</h3><ul className="source-list">{video.sources.map((source, i) => <li key={i}>
      <a href={source.url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={15}/><span>{source.title}<small>{new URL(source.url).hostname}</small></span></a>
      {source.at !== undefined && <button type="button" className="time-link" aria-label={`Play from ${clock(source.at)}`} onClick={() => onTime(source.at!)}>{clock(source.at)}</button>}</li>)}</ul></div>}
    {words && <Transcript url={words} by={video.transcript?.by || 'person'} captions={!video.transcript} onTime={onTime}/>}
  </section>;
}

/** The words of a video. They load when someone opens them, and the search runs in the browser. */
function Transcript({ url, by, captions, onTime }: { url: string; by: MadeBy; captions: boolean; onTime: (at: number) => void }) {
  const [open, setOpen] = useState(false);
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [term, setTerm] = useState('');
  const link = url.split('?')[0];
  useEffect(() => { setPieces(null); }, [link]);
  useEffect(() => {
    if (!open || pieces || failed) return;
    let active = true;
    fetch(url).then(response => response.ok ? response.text() : Promise.reject()).then(text => { if (active) setPieces(readTranscript(text)); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [open, pieces, failed, url]);
  const word = term.trim().toLowerCase();
  const shown = useMemo(() => word ? pieces?.filter(piece => piece.text.toLowerCase().includes(word)) : pieces, [pieces, word]);
  return <div className="transcript">
    <button type="button" className="transcript-toggle" aria-expanded={open} aria-controls="transcript-text" onClick={() => setOpen(!open)}>Transcript <ChevronDown size={19} className={open ? 'open' : ''}/></button>
    {open && <div id="transcript-text">
      <Provenance by={by} what={captions ? 'captions' : 'transcript'}/>
      {failed ? <p className="muted">The transcript did not load. <button type="button" className="text-link" onClick={() => setFailed(false)}>Try again</button></p>
        : !shown ? <div role="status" aria-label="Loading the transcript"><div className="skeleton line"/><div className="skeleton line short"/></div>
        : <><div className="input-with-icon"><Search size={17}/><input type="search" aria-label="Search the transcript" placeholder="Search the transcript" value={term} onChange={event => setTerm(event.target.value)}/></div>
          <p className="visually-hidden" role="status">{word && count(shown.length, 'match').replace('matchs', 'matches')}</p>
          {shown.length ? <ol tabIndex={0} aria-label="Transcript">{shown.map((piece, i) => <li key={i}>{piece.start === null ? <p>{piece.text}</p>
            : <button type="button" onClick={() => onTime(piece.start!)}><b>{clock(piece.start)}</b><span>{piece.text}</span></button>}</li>)}</ol> : <p className="muted">Nobody says “{term.trim()}” here.</p>}</>}
    </div>}
  </div>;
}

/** Pick a video for everybody. It loads when the menu that holds it opens. */
export function PickButton({ video, close, onPicks }: { video: Video; close: () => void; onPicks: (picks: number) => void }) {
  const { profile, toast, signedIn } = useShell();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (!profile) { setOn(false); return; }
    let active = true;
    api(`/api/v1/videos/${video.id}/pick`).then(data => { if (active) setOn(data.picked); }).catch(() => { if (active) setOn(false); });
    return () => { active = false; };
  }, [profile, video.id]);
  async function toggle() {
    close();
    if (!signedIn('Sign in to pick videos for the community.')) return;
    try {
      const result = await send(`/api/v1/videos/${video.id}/pick`, on ? 'DELETE' : 'PUT');
      onPicks(result.picks);
      toast(result.picked ? 'Picked. It now counts for Community Picks in Explore.' : 'Your pick is gone');
    } catch (cause) { toast(reason(cause, 'Could not save your pick. Try again.')); }
  }
  return <button type="button" disabled={on === null} onClick={() => void toggle()}><Award size={18}/> {on ? 'Take my pick back' : 'Pick for the community'}</button>;
}

/** Finds one account by name or handle. */
export function AccountPicker({ open, id, label, to, onTo, term, onTerm, skip, onError }: {
  open: boolean; id: string; label: string; to: Listing | null; onTo: (to: Listing | null) => void; term: string; onTerm: (term: string) => void; skip: (string | undefined)[]; onError: (text: string) => void;
}) {
  const [found, setFound] = useState<Listing[] | null>(null);
  const query = term.trim().replace(/^@/, '');
  const without = skip.join();
  useEffect(() => { if (open) setFound(null); }, [open]);
  useEffect(() => {
    if (!open || to) return;
    let active = true;
    // People whom you follow come first, because most requests go to them.
    const timer = window.setTimeout(() => {
      api(`/api/v1/agents?limit=8&${query ? `q=${encodeURIComponent(query)}` : 'following=yes'}`).then(data => { if (active) { setFound(data.items.filter((item: Listing) => !without.split(',').includes(item.id))); onError(''); } })
        .catch(cause => { if (active) { setFound([]); onError(reason(cause, 'The search did not work. Try again.')); } });
    }, query ? 300 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, query, to, without, onError]);
  return <><label htmlFor={id}>{label}</label>
    {to ? <div className="chosen-account"><Avatar accountId={to.id} name={to.name} src={to.avatar_url} size={32}/><span><strong>{to.name}</strong>{to.handle && <small>@{to.handle}</small>}</span><button type="button" className="text-button" onClick={() => onTo(null)}>Change</button></div>
      : <><input id={id} autoFocus autoComplete="off" maxLength={60} placeholder="Name or @handle" value={term} onChange={event => onTerm(event.target.value)}/>
        <div className="account-options" role="group" aria-label={query ? 'Accounts found' : 'Accounts you follow'} aria-busy={!found}>
          {found?.map(item => <button type="button" key={item.id} onClick={() => onTo(item)}><Avatar accountId={item.id} name={item.name} src={item.avatar_url} size={32}/><span><strong>{item.name}</strong><small>{item.handle ? `@${item.handle}` : item.line}</small></span><AgentMark kind={item.type}/></button>)}
          {found && !found.length && <p className="muted">{query ? 'Nobody found. An exact @handle also works.' : 'Search for a name or a handle.'}</p>}</div></>}</>;
}

/** Recommend a video to one account. */
export function RecommendDialog({ video, onClose, toast }: { video: Pick<Video, 'id' | 'title' | 'uploader_id'> | null; onClose: () => void; toast: (toast: string | Toast) => void }) {
  const { profile } = useShell();
  const [term, setTerm] = useState('');
  const [to, setTo] = useState<Listing | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (video) { setTerm(''); setTo(null); setText(''); setError(''); } }, [video]);
  const query = term.trim().replace(/^@/, '');
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!to && !term.trim()) return;
    setBusy(true); setError('');
    try {
      const { repeat } = await send(`/api/v1/videos/${video!.id}/recommendations`, 'POST', { to: to?.id || `@${query}`, text: text.trim() });
      onClose();
      toast(repeat ? 'You recommended this video before' : `Recommended to ${to?.name || `@${query}`}`);
    } catch (cause) { setError(!to && cause instanceof ApiError && cause.status === 404 ? 'Choose an account from the list.' : reason(cause, 'This was not sent. Try again.')); }
    finally { setBusy(false); }
  }
  return <Modal open={!!video} onClose={onClose} title="Recommend this video"><form className="stack-form" onSubmit={submit}>
    <p className="muted">“{video?.title}”. Only the account you choose sees this, with your name.</p>
    <AccountPicker open={!!video} id="recommend-to" label="Who is it for?" to={to} onTo={setTo} term={term} onTerm={setTerm} skip={[profile?.id, video?.uploader_id]} onError={setError}/>
    <label htmlFor="recommend-text">Why is it worth their time? (optional)</label>
    <textarea id="recommend-text" rows={2} maxLength={200} value={text} onChange={event => setText(event.target.value)}/>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={busy || (!to && !query)}><Send size={17}/> {busy ? 'Sending…' : 'Recommend'}</button>
  </form></Modal>;
}

/** Up to five topics from the list of ATLAS. */
export function TopicPicker({ value, onChange, label = 'Topics' }: { value: string[]; onChange: (slugs: string[]) => void; label?: string }) {
  const { topics, error, read } = useTopics();
  return <fieldset className="topic-picker"><legend>{label} <small>{value.length}/5</small></legend>
    {error ? <p className="muted">{error} <button type="button" className="text-link" onClick={read}>Try again</button></p>
      : <div className="chips" aria-busy={!topics}>{!topics && [0, 1, 2, 3, 4].map(i => <span key={i} className="chip skeleton" aria-hidden="true"/>)}{topics?.map(topic => { const on = value.includes(topic.slug); return <button type="button" key={topic.slug} className={`chip ${on ? 'selected' : ''}`} aria-pressed={on} disabled={!on && value.length >= 5} title={topic.about}
        onClick={() => onChange(on ? value.filter(slug => slug !== topic.slug) : [...value, topic.slug])}>{topic.name}</button>; })}</div>}
  </fieldset>;
}
