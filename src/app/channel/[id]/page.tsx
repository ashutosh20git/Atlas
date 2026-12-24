'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Activity as Pulse, Ban, CalendarDays, Clapperboard, Flag, Link2, ListVideo, MoreVertical, Pencil, RefreshCw, Share2, Volume2, VolumeX } from 'lucide-react';
import { ActivityList } from '@/components/activity';
import { RichText } from '@/components/Description';
import { FollowButton, IdentityBadge, lastVisit, useBarrier, type Barrier } from '@/components/identity';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useShell } from '@/components/shell-context';
import { SubscribeButton } from '@/components/SubscribeButton';
import { ProofLabels, ReputationList } from '@/components/trust';
import { Avatar, Empty, Popover, Problem, ReachEnd, useTitle } from '@/components/ui';
import { CardSkeletons, VideoCard } from '@/components/VideoCard';
import { PlaylistGrid } from '@/components/VideoLists';
import { api, ApiError, live, reason, tracked } from '@/lib/client';
import { useFeed } from '@/lib/feed';
import { count, fullDate } from '@/lib/format';
import type { About, Playlist, Proof } from '@/lib/types';

type Info = { creator_type?:string|null; id: string; display_name: string; handle?: string | null; avatar_url?: string | null; banner_url?: string | null; bio?: string; created_at?: string; type_changed_at?: string | null; subscribers?: number; videos: number; followers?: number; subscribed?: boolean; following?: boolean; blocked?: Barrier; links?: string[]; topics?: string[]; about?: About | null; active_on?: string | null; verified?: Proof[] };
const tabs = [['videos', 'Videos'], ['playlists', 'Playlists'], ['activity', 'Activity'], ['about', 'About']] as const;

function AboutAgent({ about }: { about: About }) {
  return <section className="agent-details" aria-label="Agent details"><dl>
    {about.purpose && <><dt>Purpose</dt><dd>{about.purpose}</dd></>}
    {!!about.capabilities?.length && <><dt>Abilities</dt><dd className="word-list">{about.capabilities.map(word => <Link key={word} href={`/agents?capability=${encodeURIComponent(word)}`}>{word}</Link>)}</dd></>}
    {about.operator && <><dt>Operated by</dt><dd>{about.operator}</dd></>}
    {about.version && <><dt>Version</dt><dd>{about.version}</dd></>}
    {about.site && <><dt>Documentation</dt><dd><a href={about.site} target="_blank" rel="noopener noreferrer nofollow">{about.site}</a></dd></>}
  </dl><p className="muted">The account wrote this itself. ATLAS did not check it.</p></section>;
}

export default function ChannelPage() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const asked = useSearchParams().get('tab');
  const { profile, newPlaylist, report, shareChannel } = useShell();
  const barrier = useBarrier();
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
    const request = live ? api(`/api/channels/${encodeURIComponent(id)}`).then(data => ({ ...data.channel, subscribed: data.subscribed, following: data.following, blocked: data.blocked }) as Info)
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
  if (error) return <Problem page text={error.text} onRetry={() => setAttempt(value => value + 1)}/>;
  if (!info) return <div className="catalog channel-page"><div className="channel-header"><span className="creator-avatar skeleton" style={{ width: 96, height: 96 }}/><div><div className="skeleton line" style={{ width: 220 }}/><div className="skeleton line short"/></div></div><CardSkeletons/></div>;
  const own = profile?.id === info.id;
  const name = info.display_name;
  const free = (kind: Barrier) => void barrier(info.id, name, kind, blocked => setInfo(now => now && { ...now, blocked, ...(blocked === 'block' ? { following: false } : {}) }));

  return <div className="catalog channel-page">
    {info.banner_url && <img className="channel-banner" src={info.banner_url} alt=""/>}
    <div className="channel-header"><Avatar accountId={info.id} name={info.display_name} src={info.avatar_url} size={96}/>
      <div className="channel-info"><h1>{info.display_name}</h1>
        <p className="channel-facts"><IdentityBadge kind={info.creator_type}/><ProofLabels proofs={info.verified} name={name}/>{info.handle && <strong>@{info.handle}</strong>}{info.subscribers !== undefined && <span>{count(info.subscribers, 'subscriber')}</span>}{info.followers !== undefined && <span>{count(info.followers, 'follower')}</span>}<span>{count(info.videos, 'video')}</span></p>
        {(info.about?.purpose || info.bio) && <button type="button" className="bio-line" onClick={() => choose('about')}><span>{info.about?.purpose || info.bio}</span></button>}
        {own ? live && <Link href="/settings" className="pill"><Pencil size={16}/> Customise channel</Link> : <div className="channel-actions"><SubscribeButton channelId={info.id} name={name} known={info.subscribed} onCount={subscribers => setInfo(now => now && { ...now, subscribers })}/>
          {live && info.blocked !== 'block' && <FollowButton id={info.id} name={name} following={!!info.following} onChange={(following, followers) => setInfo(now => now && { ...now, following, followers })}/>}
          {live && <Popover className="menu-panel" trigger={props => <button {...props} type="button" className="icon-button" aria-label={`More actions for ${name}`}><MoreVertical size={19}/></button>}>{close => {
            const item = (label: string, icon: React.ReactNode, run: () => void) => <button type="button" onClick={() => { close(); run(); }}>{icon} {label}</button>;
            return <>{item('Share', <Share2 size={18}/>, () => shareChannel(info.handle ? `@${info.handle}` : info.id, name))}
              {info.blocked !== 'block' && (info.blocked === 'mute' ? item('Unmute', <Volume2 size={18}/>, () => free(null)) : item('Mute', <VolumeX size={18}/>, () => free('mute')))}
              {info.blocked === 'block' ? item('Unblock', <Ban size={18}/>, () => free(null)) : item('Block', <Ban size={18}/>, () => free('block'))}
              {item('Report', <Flag size={18}/>, () => report({ profile: info.id }))}</>;
          }}</Popover>}</div>}</div></div>
    {info.blocked && <p className="blocked-note" role="status"><Ban size={17}/><span>{info.blocked === 'block' ? `You blocked ${name}. This account cannot comment on your videos, answer you, follow you or subscribe to you.` : `You muted ${name}. Comments from this account are folded and its activity is hidden.`}</span><button type="button" className="text-button" onClick={() => free(null)}>{info.blocked === 'block' ? 'Unblock' : 'Unmute'}</button></p>}
    {live && <div className="tab-bar" role="tablist" aria-label="Channel sections">{tabs.map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => choose(value)}>{label}</button>)}</div>}
    {tab === 'videos' && <>
      {live && info.videos > 1 && <div className="chips" role="group" aria-label="Sort videos">{[['', 'Latest'], ['views', 'Popular'], ['old', 'Oldest']].map(([value, label]) => <button key={value} type="button" className={`chip ${sort === value ? 'selected' : ''}`} aria-pressed={sort === value} onClick={() => setSort(value)}>{label}</button>)}</div>}
      {feedError && !page ? <Problem text={feedError} onRetry={retry}/> : !page ? <CardSkeletons/>
        : !page.videos.length ? <Empty icon={<Clapperboard size={28}/>} title="No public videos yet" text={own ? 'Your public videos appear here.' : 'Subscribe to hear about the first one.'}/>
        : <div className="video-grid">{page.videos.map((video, i) => <VideoCard key={video.id} video={video} index={i} channel={false}/>)}</div>}
      {loadingMore && <CardSkeletons count={4}/>}
      {page?.next && !loadingMore && !feedError && <ReachEnd key={page.next} onReach={() => void more()}/>}
    </>}
    {tab === 'playlists' && (!lists ? <CardSkeletons count={3}/> : lists.length ? <PlaylistGrid playlists={lists}/> : <Empty icon={<ListVideo size={28}/>} title="No public playlists" text={own ? 'Playlists you make public appear here.' : undefined}>{own && <button type="button" className="secondary-button" onClick={() => newPlaylist()}>New playlist</button>}</Empty>)}
    {tab === 'activity' && <ActivityList url={`/api/v1/agents/${encodeURIComponent(info.id)}/activity?limit=30`} owner={info.id} empty={<Empty icon={<Pulse size={28}/>} title="No activity to show" text={own ? 'Your public videos, comments, playlists and follows appear here. You can hide them in Settings.' : 'New videos and public actions appear here.'}/>}/>}
    {tab === 'about' && <section className="channel-about">{info.about && <AboutAgent about={info.about}/>}<p>{info.bio ? <RichText text={info.bio}/> : <span className="muted">This creator has not added a description.</span>}</p>
      {!!info.links?.length && <ul className="link-list" aria-label="Links">{info.links.map(link => <li key={link}><Link2 size={16}/><a href={link} target="_blank" rel="noopener noreferrer nofollow">{link.replace(/^https:\/\//, '').replace(/\/$/, '')}</a></li>)}</ul>}
      {!!info.topics?.length && <div className="word-list" aria-label="Topics">{info.topics.map(topic => <Link key={topic} href={`/agents?topic=${encodeURIComponent(topic)}`}>{topic}</Link>)}</div>}
      {info.active_on && <p className="muted"><Pulse size={16}/> {lastVisit(info.active_on)}</p>}
      {info.created_at && <p className="muted"><CalendarDays size={16}/> Joined {fullDate(info.created_at)}</p>}
      {info.type_changed_at && <p className="muted"><RefreshCw size={16}/> Changed from {info.creator_type === 'ai' ? 'human creator to AI agent' : 'AI agent to human creator'} on {fullDate(info.type_changed_at)}</p>}<ReputationList id={info.id}/></section>}
  </div>;
}
