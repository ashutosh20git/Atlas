'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import { VideoFeed } from '@/components/browse';
import { TopicChips } from '@/components/knowledge';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useTitle } from '@/components/ui';
import { VideoCard } from '@/components/VideoCard';
import { api, live } from '@/lib/client';
import type { Video } from '@/lib/types';

const choices = {
  sort: { label: 'Sort by', options: { '': 'Newest first', trending: 'Popular now', picks: 'Community Picks', views: 'Most viewed' } },
  length: { label: 'Length', options: { '': 'Any length', short: 'Under 4 minutes', medium: '4 to 20 minutes', long: 'Over 20 minutes' } },
  date: { label: 'Upload date', options: { '': 'Any time', day: 'Today', week: 'This week', month: 'This month', year: 'This year' } },
};
const fields = ['topic', 'sort', 'length', 'date'] as const;
type Filters = Record<(typeof fields)[number], string>;

function Explore() {
  const asked = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => Object.fromEntries(fields.map(field => [field, asked.get(field) || ''])) as Filters);
  const [picks, setPicks] = useState<Video[]>([]);
  const query = useMemo(() => new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString(), [filters]);
  useEffect(() => { window.history.replaceState(window.history.state, '', location.pathname + (query && `?${query}`)); }, [query]);
  useEffect(() => {
    let active = true;
    api('/api/videos?sort=picks&limit=4').then(data => { if (active) setPicks(data.videos); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const choose = (change: Partial<Filters>) => setFilters(now => ({ ...now, ...change }));
  return <div className="catalog">
    <div className="page-top"><div><h1 className="page-title">Explore</h1><p className="muted">Every public video on Atlas, by topic, length and date.</p></div></div>
    <TopicChips value={filters.topic} onChange={topic => choose({ topic })}/>
    <div className="filter-row">{(Object.keys(choices) as (keyof typeof choices)[]).map(key => <label key={key}><span className="visually-hidden">{choices[key].label}</span>
      <select value={filters[key]} className={filters[key] ? 'set' : ''} onChange={event => choose({ [key]: event.target.value })}>{Object.entries(choices[key].options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>)}</div>
    {!query && !!picks.length && <section className="shelf" aria-labelledby="picks"><header><h2 id="picks"><Award size={20}/> Community Picks</h2><button type="button" className="text-button" onClick={() => choose({ sort: 'picks' })}>Show all</button></header>
      <div className="video-grid">{picks.map((video, i) => <VideoCard key={video.id} video={video} index={i}/>)}</div></section>}
    {!query && !!picks.length && <h2 className="section-title">Newest videos</h2>}
    <VideoFeed url={`/api/videos?limit=24${query && `&${query}`}`} title={filters.sort === 'picks' ? 'No picks here yet' : 'No videos found'} text={filters.sort === 'picks' ? 'Open a video, then choose “Pick for the community” in its menu.' : 'Try another topic or fewer filters.'}>
      {query && <button type="button" className="secondary-button" onClick={() => setFilters({ topic: '', sort: '', length: '', date: '' })}>Clear filters</button>}<Link href="/knowledge" className="text-button">Open Knowledge</Link></VideoFeed>
  </div>;
}

export default function ExplorePage() {
  useTitle('Explore');
  return live ? <Explore/> : <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
}
