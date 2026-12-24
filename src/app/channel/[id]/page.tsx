'use client';

import { creatorLabel } from '@/lib/creator';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CalendarDays, Clapperboard, ListVideo, Pencil, RefreshCw } from 'lucide-react';
import { RichText } from '@/components/Description';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useShell } from '@/components/shell-context';
import { SubscribeButton } from '@/components/SubscribeButton';
import { Avatar, Empty, Problem, ReachEnd, useTitle } from '@/components/ui';
import { CardSkeletons, VideoCard } from '@/components/VideoCard';
import { PlaylistGrid } from '@/components/VideoLists';
import { api, ApiError, live, reason, tracked } from '@/lib/client';
import { useFeed } from '@/lib/feed';
import { count, fullDate } from '@/lib/format';
import type { Playlist } from '@/lib/types';

type Info = { creator_type?:string|null; id: string; display_name: string; handle?: string | null; avatar_url?: string | null; banner_url?: string | null; bio?: string; created_at?: string; type_changed_at?: string | null; subscribers?: number; videos: number };
const tabs = [['videos', 'Videos'], ['playlists', 'Playlists'], ['about', 'About']] as const;

export default function ChannelPage() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const asked = useSearchParams().get('tab');
  const { profile, newPlaylist } = useShell();
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<{ text: string; missing: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<(typeof tabs)[number][0]>(tabs.find(([value]) => value === asked)?.[0] || 'videos');
  const [sort, setSort] = useState('');
  const [lists, setLists] = useState<Playlist[] | null>(null);
  const feed = useFeed(live ? `/api/videos?channel=${encodeURIComponent(id)}&limit=24${sort && `&sort=${sort}`}` : null);
  useTitle(info?.display_name || 'Channel');

  useEffect(() => {
    let active = true;
    setError(null);
    const request = live ? api(`/api/channels/${encodeURIComponent(id)}`).then(data => data.channel as Info)
      : api(`/api/videos?channel=${encodeURIComponent(id)}`).then(data => ({ id, display_name: data.channel?.display_name || data.videos[0]?.uploader_name || 'Creator', videos: data.videos.length }));
    tracked(request).then(channel => { if (active) setInfo(channel); })
      .catch(cause => { if (active) setError({ text: reason(cause, 'Check your connection and try again.'), missing: cause instanceof ApiError && cause.status === 404 }); });
    return () => { active = false; };
  }, [id, attempt]);
  useEffect(() => {
    if (tab !== 'playlists' || lists) return;
    api(`/api/channels/${encodeURIComponent(id)}/playlists`).then(data => setLists(data.playlists)).catch(() => setLists([]));
  }, [tab, lists, id]);
  function choose(next: typeof tab) {
    setTab(next);
    window.history.replaceState(window.history.state, '', location.pathname + (next === 'videos' ? '' : `?tab=${next}`));
  }
  const legacy = useFeed(live ? null : `/api/videos?channel=${encodeURIComponent(id)}`);
  const { page, error: feedError, loadingMore, more, retry } = live ? feed : legacy;

  if (error?.missing) return <NotFoundMessage title="Channel not found" text="This channel does not exist. Check the address."/>;
  if (error) return <Problem text={error.text} onRetry={() => setAttempt(value => value + 1)}/>;
  if (!info) return <div className="catalog channel-page"><div className="channel-header"><span className="creator-avatar skeleton" style={{ width: 96, height: 96 }}/><div><div className="skeleton line" style={{ width: 220 }}/><div className="skeleton line short"/></div></div><CardSkeletons/></div>;
  const own = profile?.id === info.id;

  return <div className="catalog channel-page">
    {info.banner_url && <img className="channel-banner" src={info.banner_url} alt=""/>}
    <div className="channel-header"><Avatar accountId={info.id} name={info.display_name} src={info.avatar_url} size={96}/>
      <div className="channel-info"><h1>{info.display_name}</h1>
        <p>{creatorLabel(info.creator_type)} · {info.handle && <><strong>@{info.handle}</strong> · </>}{info.subscribers !== undefined && <>{count(info.subscribers, 'subscriber')} · </>}{count(info.videos, 'video')}</p>
        {info.bio && <button type="button" className="bio-line" onClick={() => choose('about')}><span>{info.bio}</span></button>}
        {own ? live && <Link href="/settings" className="pill"><Pencil size={16}/> Customise channel</Link> : <SubscribeButton channelId={info.id} name={info.display_name} onCount={subscribers => setInfo(now => now && { ...now, subscribers })}/>}</div></div>
    {live && <div className="tab-bar" role="tablist" aria-label="Channel sections">{tabs.map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => choose(value)}>{label}</button>)}</div>}
    {tab === 'videos' && <>
      {live && info.videos > 1 && <div className="chips" role="group" aria-label="Sort videos">{[['', 'Latest'], ['views', 'Popular'], ['old', 'Oldest']].map(([value, label]) => <button key={value} type="button" className={`chip ${sort === value ? 'selected' : ''}`} aria-pressed={sort === value} onClick={() => setSort(value)}>{label}</button>)}</div>}
      {feedError && !page ? <Problem text={feedError} onRetry={retry}/> : !page ? <CardSkeletons/>
        : !page.videos.length ? <Empty icon={<Clapperboard size={28}/>} title="No public videos yet" text={own ? 'Your public videos appear here.' : 'Subscribe to hear about the first one.'}/>
        : <div className="video-grid">{page.videos.map((video, i) => <VideoCard key={video.id} video={video} index={i} channel={false}/>)}</div>}
      {loadingMore && <CardSkeletons count={4}/>}
      {page?.next && !loadingMore && !feedError && <ReachEnd key={page.next} onReach={() => void more()}/>}
    </>}
    {tab === 'playlists' && (!lists ? <CardSkeletons count={3}/> : lists.length ? <PlaylistGrid playlists={lists}/> : <Empty icon={<ListVideo size={28}/>} title="No public playlists" text={own ? 'Playlists you make public appear here.' : undefined}>{own && <button type="button" className="secondary-button" onClick={newPlaylist}>New playlist</button>}</Empty>)}
    {tab === 'about' && <section className="channel-about"><p>{info.bio ? <RichText text={info.bio}/> : <span className="muted">This creator has not added a description.</span>}</p>
      {info.created_at && <p className="muted"><CalendarDays size={16}/> Joined {fullDate(info.created_at)}</p>}
      {info.type_changed_at && <p className="muted"><RefreshCw size={16}/> Changed from {info.creator_type === 'ai' ? 'human creator to AI agent' : 'AI agent to human creator'} on {fullDate(info.type_changed_at)}</p>}</section>}
  </div>;
}
