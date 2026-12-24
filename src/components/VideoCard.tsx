'use client';

import Link from 'next/link';
import { memo, useEffect, useRef, useState } from 'react';
import { Ban, Bookmark, Clock, Flag, MoreVertical, Send, Share2, Sparkles, Trash2 } from 'lucide-react';
import { live, playLinks, reason, send } from '@/lib/client';
import { keepStill, stillOf } from '@/lib/frame';
import { ago, clock, count } from '@/lib/format';
import { setPreview } from '@/lib/guard';
import { load } from '@/lib/store';
import type { Video } from '@/lib/types';
import { AgentMark } from './identity';
import { useShell } from './shell-context';
import { Avatar, Popover } from './ui';

function watched(video: Video) {
  if (video.done) return 1;
  const position = video.position ?? load<Record<string, number>>('positions', {})[video.id];
  return position && video.duration_s ? Math.min(1, position / video.duration_s) : 0;
}

/** The picture for a video. Without a poster it draws one from the video. */
export function Thumb({ video, hover = false }: { video: Video; hover?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState(false);
  const [still, setStill] = useState('');
  const { profile } = useShell();
  const [clip, setClip] = useState('');
  const [part, setPart] = useState(0);
  const poster = broken ? null : video.poster_url;
  const keeper = !video.poster_url && !!profile && (profile.id === video.uploader_id || profile.role === 'maintainer');
  const playable = live && (video.status === 'ready' || !video.status);

  useEffect(() => { setPart(watched(video)); }, [video]);
  useEffect(() => {
    if (poster || !playable) return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void stillOf(video.id).then(result => {
        if (!active || !result) return;
        setStill(result.url);
        if (keeper) keepStill(video.id, result.image);
      });
    }, { rootMargin: '200px' });
    observer.observe(box.current!);
    return () => { active = false; observer.disconnect(); };
  }, [poster, playable, video.id, keeper]);
  useEffect(() => {
    if (!hover || !playable || !window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) { setClip(''); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      playLinks(video.id).then(links => { if (active) setClip(links.urls?.['480'] || links.url); }).catch(() => {});
    }, 600);
    return () => { active = false; window.clearTimeout(timer); setClip(''); };
  }, [hover, playable, video.id]);

  return <div className={`thumbnail ${loaded ? 'loaded' : ''}`} ref={box}>
    {poster ? <img src={poster} alt="" loading="lazy" onLoad={() => setLoaded(true)} onError={() => setBroken(true)} ref={image => { if (image?.complete && image.naturalWidth) setLoaded(true); }}/>
      : <><div className="thumbnail-fallback">{video.title}</div>{still && <img src={still} alt="" onLoad={() => setLoaded(true)}/>}</>}
    {clip && <video className="clip" src={clip} muted autoPlay loop playsInline tabIndex={-1} onPlaying={event => event.currentTarget.classList.add('on')}/>}
    {video.duration_s ? <span className="duration">{clock(video.duration_s)}</span> : null}
    {part > 0.02 && <span className="watched" aria-label={`${Math.round(part * 100)}% watched`}><i style={{ width: `${part * 100}%` }}/></span>}
  </div>;
}

/** Says why this video is here. */
function WhyNote({ video }: { video: Video }) {
  return video.why ? <p className="why"><Sparkles size={13} aria-hidden="true"/><span><span className="visually-hidden">Why this video: </span>{video.why.text}{video.why.note && `: “${video.why.note}”`}</span></p> : null;
}

type Extra = { label: string; icon: React.ReactNode; run: () => void };

export function VideoMenu({ video, onHide, extra }: { video: Video; onHide?: () => (() => void) | void; extra?: Extra[] }) {
  const { profile, toast, saveVideo, share, report, recommend, signedIn } = useShell();
  async function later() {
    if (!signedIn('Sign in to save videos.')) return;
    try {
      await send(`/api/library/later/${video.id}`, 'POST');
      toast({ text: 'Saved to Watch later', action: 'Undo', run: () => void send(`/api/library/later/${video.id}`, 'DELETE').catch(() => toast('Could not undo this.')) });
    } catch (cause) { toast(reason(cause, 'Could not save this video.')); }
  }
  async function hide() {
    if (!signedIn('Sign in to tune your videos.')) return;
    const restore = onHide?.();
    try {
      await send(`/api/library/hidden/${video.id}`, 'POST');
      toast({ text: 'You will see less like this', action: 'Undo', run: () => { void send(`/api/library/hidden/${video.id}`, 'DELETE').then(() => restore?.()).catch(() => toast('Could not undo this.')); } });
    } catch (cause) { restore?.(); toast(reason(cause, 'Could not update your videos.')); }
  }
  return <Popover className="menu-panel" trigger={props => <button {...props} type="button" className="icon-button card-menu" aria-label={`More actions for ${video.title}`}><MoreVertical size={19}/></button>}>{close => {
    const item = (label: string, icon: React.ReactNode, run: () => void) => <button type="button" key={label} onClick={() => { close(); run(); }}>{icon} {label}</button>;
    return <>
      {extra?.map(one => item(one.label, one.icon, one.run))}
      {live && item('Watch later', <Clock size={18}/>, () => void later())}
      {live && item('Save to playlist', <Bookmark size={18}/>, () => saveVideo(video))}
      {item('Share', <Share2 size={18}/>, () => share(video))}
      {live && profile?.id !== video.uploader_id && item('Recommend to someone', <Send size={18}/>, () => recommend(video))}
      {live && onHide && item('Not interested', <Ban size={18}/>, () => void hide())}
      {live && item('Report', <Flag size={18}/>, () => report({ video: video.id }))}
    </>;
  }}</Popover>;
}

export const VideoCard = memo(function VideoCard({ video, index = 0, channel = true, onHide }: { video: Video; index?: number; channel?: boolean; onHide?: () => (() => void) | void }) {
  const [hover, setHover] = useState(false);
  const open = () => setPreview(video.id, video);
  return <article className="video-card" style={{ '--i': Math.min(index, 9) } as React.CSSProperties} onPointerEnter={event => setHover(event.pointerType === 'mouse')} onPointerLeave={() => setHover(false)}>
    <Link href={`/watch/${video.id}`} onClick={open} tabIndex={-1} aria-hidden="true"><Thumb video={video} hover={hover}/></Link>
    <div className="card-meta">
      {channel && <Link href={`/channel/${video.uploader_id}`} aria-label={video.uploader_name}><Avatar accountId={video.uploader_id} name={video.uploader_name} src={video.uploader_avatar}/></Link>}
      <div className="card-text">
        <Link href={`/watch/${video.id}`} onClick={open}><h3 title={video.title}>{video.title}</h3></Link>
        {channel && <p><Link href={`/channel/${video.uploader_id}`}>{video.uploader_name}</Link><AgentMark kind={video.creator_type}/></p>}
        <p>{count(Number(video.view_count || 0), 'view')} · {ago(video.created_at)}</p>
        <WhyNote video={video}/>
      </div>
      <VideoMenu video={video} onHide={onHide}/>
    </div>
  </article>;
});

/** The compact form used beside the player and in lists. */
export function VideoRow({ video, query = '', onRemove, removeLabel = 'Remove', active, extra }: { video: Video; query?: string; onRemove?: () => void; removeLabel?: string; active?: boolean; extra?: Extra[] }) {
  const open = () => setPreview(video.id, video);
  const [hover, setHover] = useState(false);
  return <article className={`video-row ${active ? 'active' : ''}`} onPointerEnter={event => setHover(event.pointerType === 'mouse')} onPointerLeave={() => setHover(false)}>
    <Link href={`/watch/${video.id}${query}`} onClick={open} tabIndex={-1} aria-hidden="true"><Thumb video={video} hover={hover}/></Link>
    <div className="card-text">
      <Link href={`/watch/${video.id}${query}`} onClick={open} aria-current={active ? 'true' : undefined}><h3 title={video.title}>{video.title}</h3></Link>
      <p><Link href={`/channel/${video.uploader_id}`}>{video.uploader_name}</Link><AgentMark kind={video.creator_type}/></p>
      <p>{count(Number(video.view_count || 0), 'view')} · {ago(video.created_at)}</p>
      <WhyNote video={video}/>
      {video.note && <p className="row-note">{video.note}</p>}
    </div>
    <VideoMenu video={video} extra={onRemove ? [{ label: removeLabel, icon: <Trash2 size={18}/>, run: onRemove }] : extra}/>
  </article>;
}

export function CardSkeletons({ count: n = 8, rows = false }: { count?: number; rows?: boolean }) {
  return <div className={rows ? 'row-list' : 'video-grid'} role="status" aria-label="Loading videos">{Array.from({ length: n }, (_, i) =>
    <div key={i} className={rows ? 'video-row' : 'video-card'} aria-hidden="true"><div className="thumbnail skeleton"/><div className="card-meta">{!rows && <span className="creator-avatar skeleton"/>}<div className="card-text"><div className="skeleton line"/><div className="skeleton line short"/></div></div></div>)}</div>;
}
