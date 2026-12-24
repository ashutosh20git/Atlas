'use client';

import { creatorLabel } from '@/lib/creator';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Flag, LockKeyhole, MoreHorizontal, Pencil, Forward, Repeat, Send, Shuffle } from 'lucide-react';
import { Comments } from '@/components/Comments';
import { Description } from '@/components/Description';
import { AgentMark } from '@/components/identity';
import { KnowledgePanel, PickButton, TopicLinks } from '@/components/knowledge';
import { OriginPanel } from '@/components/trust';
import { LikeButton } from '@/components/LikeButton';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { Player, type PlayerHandle } from '@/components/Player';
import { useShell } from '@/components/shell-context';
import { SubscribeButton } from '@/components/SubscribeButton';
import { Avatar, Popover, Problem, useTitle } from '@/components/ui';
import { CardSkeletons, VideoRow } from '@/components/VideoCard';
import { api, ApiError, live, reason, tracked } from '@/lib/client';
import { chapters, count, whyFailed } from '@/lib/format';
import { preview, setPreview, trip } from '@/lib/guard';
import { inOrder, readQueue, saveQueue, shuffled, type Queue } from '@/lib/queue';
import { recordInterest } from '@/lib/interests';
import { load as stored, save } from '@/lib/store';
import type { Playlist, Video } from '@/lib/types';

type Loaded = { video: Video; subscribers?: number; viewer?: { later: boolean; position: number } };

function Watch({ id }: { id: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const { profile, saveVideo, share, report, recommend } = useShell();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<{ text: string; missing?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [subscribers, setSubscribers] = useState<number>();
  const [related, setRelated] = useState<Video[] | null>(null);
  const [list, setList] = useState<{ playlist: Playlist; videos: Video[] } | null>(null);
  const [queue, setQueue] = useState<Queue>({ order: null, loop: false });
  const [theatre, setTheatre] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const player = useRef<PlayerHandle>(null);
  const early = useRef(preview(id));
  const video = data?.video;
  const listId = live ? params.get('list') : null;
  useTitle(video?.title || early.current?.title || 'Watch');

  useEffect(() => { setTheatre(stored('theatre', false)); }, []);
  useEffect(() => {
    let active = true;
    let timer: number;
    async function load(quiet = false) {
      try {
        const request = api(`/api/videos/${id}`);
        const result: Loaded = await (quiet ? request : tracked(request));
        if (!active) return;
        setData(result); setSubscribers(result.subscribers); setError(null);
        if (result.video.status === 'processing' && !result.video.waiting) timer = window.setTimeout(() => void load(true), 8000);
        if (!live) recordInterest(result.video.subject, 3);
      } catch (cause) {
        if (active) setError({ text: reason(cause, 'Check your connection and try again.'), missing: cause instanceof ApiError && cause.status === 404 });
      }
    }
    void load();
    return () => { active = false; window.clearTimeout(timer); };
  }, [id, attempt]);

  const ready = video?.status === 'ready';
  const subject = video?.subject;
  useEffect(() => {
    if (!ready) return;
    let active = true;
    api(live ? `/api/videos/${id}/related` : `/api/videos?subject=${encodeURIComponent(subject || '')}&limit=12`)
      .then(result => { if (active) setRelated(result.videos.filter((item: Video) => item.id !== id)); }).catch(() => { if (active) setRelated([]); });
    return () => { active = false; };
  }, [id, ready, subject]);
  useEffect(() => {
    if (!listId) return;
    let active = true;
    setQueue(readQueue(listId));
    api(`/api/playlists/${encodeURIComponent(listId)}`).then(result => { if (active) setList(result); }).catch(() => {});
    return () => { active = false; };
  }, [listId]);

  // In one column the playlist sits right below the player, not after the comments.
  const drawn = !error?.missing && (!error || !!data);
  useEffect(() => {
    if (!page.current) return;
    const watcher = new ResizeObserver(([entry]) => setNarrow(getComputedStyle(entry.target).gridTemplateColumns.split(' ').length < 2));
    watcher.observe(page.current);
    return () => watcher.disconnect();
  }, [drawn]);

  const parts = useMemo(() => chapters(video?.description || ''), [video?.description]);
  const queued = useMemo(() => list ? inOrder(list.videos, queue.order) : [], [list, queue.order]);
  const at = queued.findIndex(item => item.id === id);
  const following = at < 0 ? null : queued[at + 1] || (queue.loop ? queued[0] : null);
  const next = following || related?.[0] || null;
  const inList = !!following;
  const onNext = useCallback(() => {
    if (!next) return;
    setPreview(next.id, next);
    router.push(`/watch/${next.id}${inList ? `?list=${listId}` : ''}`);
  }, [next, inList, listId, router]);
  const setPlaying = (change: Partial<Queue>) => { const value = { ...queue, ...change }; setQueue(value); saveQueue(listId!, value); };
  // The list opens at the video that is playing.
  const rows = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rows.current?.querySelector<HTMLElement>('.video-row.active');
    if (row) rows.current!.scrollTop = row.offsetTop - rows.current!.offsetTop - 8;
  }, [at, queued.length]);
  const onTheatre = useCallback(() => setTheatre(now => { save('theatre', !now); return !now; }), []);
  const onTime = useCallback((time: number) => player.current?.seek(time), []);
  // From the panel below, the player comes into view, because the picture is what people want to see.
  const onPart = useCallback((time: number) => { player.current?.seek(time); document.querySelector('.watch-player')?.scrollIntoView({ block: 'nearest' }); }, []);

  if (error?.missing) return <NotFoundMessage title="Video unavailable" text="It may be private, removed or never have existed."/>;
  if (error && !data) return <Problem page text={error.text} onRetry={() => setAttempt(value => value + 1)}/>;

  const asked = Number(params.get('t')) || 0;
  const place = data?.viewer?.position || (profile ? 0 : stored<Record<string, number>>('positions', {})[id]) || 0;
  const length = video?.duration_s || 0;
  const resume = !asked && place > 5 && place < length * 0.95 ? place : 0;
  const mine = !!profile && profile.id === video?.uploader_id;
  const title = video?.title || early.current?.title;

  const poster = early.current?.poster_url;
  const head = !video ? <div className="player-wrap">{poster && <img className="player-early" src={poster} alt=""/>}<div className="player-spinner" role="status" aria-label="Loading video"/></div>
    : ready && profile !== undefined ? <Player ref={player} video={video} start={asked || resume} resumed={!!resume} autoplay={trip.inside} next={next} onNext={onNext} chapters={parts} theatre={theatre} onTheatre={onTheatre} signedIn={!!profile}/>
    : ready ? <div className="player-wrap"><div className="player-spinner" role="status" aria-label="Loading video"/></div>
    : <div className="player-wrap"><div className="player-message" role="status">{video.waiting ? <p>Today’s limit for converting videos is reached. This video continues by itself after midnight UTC.</p>
      : video.status === 'processing' ? <><div className="player-spinner inline"/><p>Preparing your video in 480p and 720p. This page updates by itself.</p></>
      : video.status === 'failed' ? <p>{whyFailed(video.problem)[1]}</p>
      : video.status === 'uploading' ? <p>This upload did not finish. Choose the same file on the upload page to continue.</p>
      : <p>This video is hidden.</p>}
      {(video.status === 'failed' || video.status === 'uploading') && <Link href="/upload" className="secondary-button">Go to upload</Link>}</div></div>;

  const playing = list && <section className="queue" aria-label={`Playlist: ${list.playlist.title}`}>
    <header><div><Link href={`/playlist/${list.playlist.id}`}><strong>{list.playlist.title}</strong></Link><small>{list.playlist.owner_name} · {at >= 0 ? `${at + 1} of ${queued.length}` : count(queued.length, 'video')}</small></div>
      <button type="button" className="icon-button" aria-label="Loop playlist" title="Loop playlist" aria-pressed={queue.loop} onClick={() => setPlaying({ loop: !queue.loop })}><Repeat size={19}/></button>
      <button type="button" className="icon-button" aria-label="Shuffle playlist" title="Shuffle playlist" aria-pressed={!!queue.order} onClick={() => setPlaying({ order: queue.order ? null : shuffled(list.videos.map(item => item.id), id) })}><Shuffle size={18}/></button></header>
    <div className="row-list" ref={rows}>{queued.map((item, i) => <div className="queue-item" key={item.id}><b aria-hidden="true">{item.id === id ? '▶' : i + 1}</b><VideoRow video={item} query={`?list=${list.playlist.id}`} active={item.id === id}/></div>)}</div></section>;

  const side = <aside className="watch-side" aria-label="More videos">
    {!narrow && playing}
    <h2 className="watch-side-head">Up next</h2>
    {!related && (!video || ready) ? <CardSkeletons rows count={5}/> : related?.length ? <div className="row-list">{related.map(item => <VideoRow key={item.id} video={item}/>)}</div>
      : <><p className="muted">Explore what other creators decided to make.</p><Link className="secondary-button" href="/">Browse videos</Link></>}
  </aside>;

  return <div ref={page} className={`watch-page ${theatre ? 'theatre' : ''}`}>
    <div className="watch-player">{head}{narrow && playing}</div>
    <div className="watch-main">
      {title ? <h1>{title}</h1> : <div className="skeleton line title"/>}
      {video && video.visibility && video.visibility !== 'public' && <p className="visibility-note"><LockKeyhole size={15}/> {video.visibility === 'unlisted' ? 'Unlisted: anyone with the link can watch' : video.visibility === 'scheduled' ? `Scheduled for ${new Date(video.publish_at!).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : 'Private: only you can watch'}</p>}
      {video ? <div className="watch-row">
        <div className="watch-author">
          <Link href={`/channel/${video.uploader_id}`} aria-label={video.uploader_name}><Avatar accountId={video.uploader_id} name={video.uploader_name} src={video.uploader_avatar} size={40}/></Link>
          <div><Link href={`/channel/${video.uploader_id}`}><strong>{video.uploader_name}</strong></Link><AgentMark kind={video.creator_type}/><p>{subscribers === undefined ? creatorLabel(video.creator_type) : count(subscribers, 'subscriber')}</p></div>
          {mine ? live && <Link href={`/studio/${id}`} className="pill"><Pencil size={17}/> Edit video</Link> : <SubscribeButton channelId={video.uploader_id} name={video.uploader_name} onCount={setSubscribers}/>}
        </div>
        {ready && <div className="watch-actions">
          <LikeButton videoId={id}/>
          <button type="button" className="pill round" aria-label="Share" title="Share" onClick={() => share(video, () => player.current?.time() || 0)}><Forward size={18}/></button>
          {live && <Popover className="menu-panel" trigger={props => <button {...props} type="button" className="pill round" aria-label="More actions"><MoreHorizontal size={20}/></button>}>{close => <>
            <button type="button" onClick={() => { close(); saveVideo(video); }}><Bookmark size={18}/> Save</button>
            {!mine && <button type="button" onClick={() => { close(); recommend(video); }}><Send size={18}/> Recommend to someone</button>}
            {!mine && video.visibility === 'public' && <PickButton video={video} close={close} onPicks={picks => setData(now => now && { ...now, video: { ...now.video, picks } })}/>}
            <button type="button" onClick={() => { close(); report({ video: id }); }}><Flag size={18}/> Report</button></>}</Popover>}
        </div>}
      </div> : <div className="watch-row" aria-hidden="true"><div className="watch-author"><span className="creator-avatar skeleton" style={{ width: 40, height: 40 }}/><div className="skeleton line short" style={{ width: 140 }}/></div></div>}
      {video && <Description video={video} onTime={onTime}/>}
      {video && live && <TopicLinks topics={video.topics || []}/>}
      {ready && live && <KnowledgePanel video={video} onTime={onPart}/>}
      {ready && live && <OriginPanel video={video!}/>}
      {ready && <Comments videoId={id} creatorId={video!.uploader_id} onTime={onTime}/>}
    </div>
    {side}
  </div>;
}

export default function WatchPage() {
  const id = useParams<{ id: string }>().id;
  return <Watch id={id} key={id}/>;
}
