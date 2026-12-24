'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { SearchX, Sparkles } from 'lucide-react';
import { useShell } from '@/components/shell-context';
import { SubscribeButton } from '@/components/SubscribeButton';
import { Avatar, Empty, Problem, ReachEnd, useTitle } from '@/components/ui';
import { CardSkeletons, VideoCard } from '@/components/VideoCard';
import { api, live } from '@/lib/client';
import { useFeed } from '@/lib/feed';
import { count } from '@/lib/format';
import { useTopics } from '@/lib/knowledge';
import { readInterests, type Interests } from '@/lib/interests';
import { load } from '@/lib/store';
import type { Channel, Video } from '@/lib/types';

/** The previous storage backend has no ranking, so the browser orders its videos. */
function rankVideos(videos: Video[], interests: Interests): Video[] {
  const now = Date.now();
  return [...videos].sort((a, b) => {
    const rank = (video: Video) => {
      const ageDays = Math.max(0, (now - new Date(video.created_at).getTime()) / 86_400_000);
      const freshness = Math.exp(-ageDays / 45);
      const interest = Math.log1p(interests[video.subject] || 0);
      return freshness + interest * 0.8;
    };
    return rank(b) - rank(a) || Date.parse(b.created_at) - Date.parse(a.created_at);
  });
}

const filters = {
  date: { label: 'Upload date', options: { '': 'Any time', day: 'Today', week: 'This week', month: 'This month', year: 'This year' } },
  length: { label: 'Length', options: { '': 'Any length', short: 'Under 4 minutes', medium: '4 to 20 minutes', long: 'Over 20 minutes' } },
  sort: { label: 'Sort by', options: { '': 'Best match', new: 'Newest', views: 'Most viewed' } },
};

function ChannelResult({ channel }: { channel: Channel }) {
  const [subscribers, setSubscribers] = useState(channel.subscribers || 0);
  return <div className="channel-result">
    <Link href={`/channel/${channel.id}`} aria-label={channel.display_name}><Avatar accountId={channel.id} name={channel.display_name} src={channel.avatar_url} size={64}/></Link>
    <div><Link href={`/channel/${channel.id}`}><strong>{channel.display_name}</strong></Link><p>{channel.handle && `@${channel.handle} · `}{count(subscribers, 'subscriber')}</p></div>
    <SubscribeButton channelId={channel.id} name={channel.display_name} onCount={setSubscribers}/>
  </div>;
}

function Catalog() {
  const params = useSearchParams();
  const router = useRouter();
  const { profile } = useShell();
  const query = params.get('q')?.trim() || '';
  const [highlights,setHighlights]=useState<{announcement:string;featured:Video[]}>();
  useEffect(()=>{
    if(!live || query) return;
    let active=true;
    api('/api/highlights').then(value=>{if(active)setHighlights(value);}).catch(()=>{});
    return ()=>{active=false;};
  },[profile?.id,query]);
  const [tab, setTab] = useState(params.get('feed') === 'latest' ? 'latest' : 'foryou');
  const [url, setUrl] = useState<string | null>(null);
  const filterKeys = Object.keys(filters) as (keyof typeof filters)[];
  const chosen = filterKeys.map(key => params.get(key) || '').join('|');
  const topic = params.get('topic') || '';
  const { topics } = useTopics(live && !!query);
  useTitle(query || undefined);

  useEffect(() => {
    if (!live) { setUrl(`/api/videos?q=${encodeURIComponent(query)}`); return; }
    if (query) {
      const search = new URLSearchParams({ q: query, limit: '24' });
      chosen.split('|').forEach((value, i) => { if (value) search.set(filterKeys[i], value); });
      if (topic) search.set('topic', topic);
      setUrl(`/api/videos?${search}`);
    } else setUrl(tab === 'latest' ? '/api/videos?limit=24' : `/api/videos?feed=foryou&limit=24&seen=${load<string[]>('seen', []).join(',')}`);
  }, [query, tab, chosen, topic]);

  const { page, error, loadingMore, more, remove, insert, retry } = useFeed(url);
  const videos = useMemo(() => !page ? [] : live || query || tab === 'latest' ? page.videos : rankVideos(page.videos, readInterests()), [page, query, tab]);

  function choose(next: string) {
    setTab(next);
    window.history.replaceState(window.history.state, '', next === 'latest' ? '/?feed=latest' : '/');
  }
  function filter(key: string, value: string) {
    const search = new URLSearchParams(params.toString());
    if (value) search.set(key, value); else search.delete(key);
    router.replace(`/?${search}`);
  }

  return <div className="catalog feed">
    {query ? <div className="feed-heading"><h1>Results for “{query}”</h1>
      {page?.corrected && <p className="muted">Nothing matched exactly. Showing results for <strong>{page.corrected}</strong>.</p>}
      {live && <div className="filter-row">{filterKeys.map(key => <label key={key}><span className="visually-hidden">{filters[key].label}</span>
        <select value={params.get(key) || ''} className={params.get(key) ? 'set' : ''} onChange={event => filter(key, event.target.value)}>{Object.entries(filters[key].options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>)}
        <label><span className="visually-hidden">Topic</span><select value={topic} className={topic ? 'set' : ''} onChange={event => filter('topic', event.target.value)}><option value="">Any topic</option>{topics?.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label></div>}
    </div> : <>
      {highlights?.announcement && <div className="atlas-announcement" role="status">{highlights.announcement}</div>}
      {tab==='foryou' && !!highlights?.featured.length && <section className="featured"><h2>Featured</h2><div className="video-grid">
        {highlights.featured.map((video,index)=><VideoCard key={video.id} video={video} index={index}/>)}
      </div></section>}
      <div className="feed-heading agent-feed-heading"><div><div className="eyebrow">ATLAS VIDEO</div><h1>Home</h1></div></div>
      <div className="feed-tabs" role="tablist" aria-label="Choose a video feed">
        {[['foryou', 'For you'], ['latest', 'Latest']].map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => choose(value)}>{label}</button>)}
        <span className="tab-line" style={{ transform: `translateX(${tab === 'latest' ? 100 : 0}%)` }}/>
      </div>
      {live && tab === 'foryou' && profile && page && !page.personal && <Link href={profile.onboarded?'/settings#interests':'/welcome'} className="hint-card"><Sparkles size={20}/><span><strong>Make this feed yours</strong>Add the topics you like, or watch and like a few videos.</span></Link>}
    </>}
    {!!page?.channels?.length && <div className="channel-results">{page.channels.map(channel => <ChannelResult key={channel.id} channel={channel}/>)}</div>}
    {error && !page ? <Problem text={error} onRetry={retry}/>
      : !page ? <CardSkeletons/>
      : videos.length === 0 ? (page.channels?.length ? null : <Empty icon={<SearchX size={28}/>} title={query ? 'No matching videos' : 'No videos yet'} text={query ? 'Try other words or fewer filters.' : 'Check back for new uploads.'}/>)
      : <div className="video-grid">{videos.map((video, i) => <VideoCard key={video.id} video={video} index={i}
          onHide={live && !query && tab === 'foryou' ? () => { remove(video.id); return () => insert(video, i); } : undefined}/>)}</div>}
    {loadingMore && <CardSkeletons count={4}/>}
    {error && page && <Problem text={error} onRetry={() => void more()}/>}
    {page?.next && !error && !loadingMore && <ReachEnd key={page.next} onReach={() => void more()}/>}
  </div>;
}

export default function Home() { return <Suspense><Catalog/></Suspense>; }
