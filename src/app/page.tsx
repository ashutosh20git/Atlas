'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { SearchX } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { readInterests, recordInterest, type Interests } from '@/lib/interests';
import type { Video } from '@/lib/types';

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

function Catalog() {
  const params = useSearchParams();
  const query = params.get('q')?.trim() || '';
  const [videos, setVideos] = useState<Video[]>([]);
  const [filter, setFilter] = useState('For you');
  const [interests, setInterests] = useState<Interests>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { setInterests(readInterests()); }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/videos?q=${encodeURIComponent(query)}`)
      .then(response => response.json())
      .then(data => {
        if (!active) return;
        if (data.error) setError(data.error);
        else { setVideos(data.videos); setError(''); }
        setLoading(false);
      })
      .catch(() => { if (active) { setError('Could not load videos'); setLoading(false); } });
    return () => { active = false; };
  }, [query]);

  const subjects = useMemo(() => Array.from(new Set(videos.map(video => video.subject))).sort(), [videos]);
  const visible = useMemo(() => {
    const selected = subjects.includes(filter) ? videos.filter(video => video.subject === filter) : videos;
    if (query || filter === 'Latest' || subjects.includes(filter)) return selected;
    return rankVideos(selected, interests);
  }, [videos, filter, interests, subjects, query]);

  function chooseFilter(next: string) {
    setFilter(next);
    if (subjects.includes(next)) setInterests(recordInterest(next, 1));
  }

  return <AppShell><div className="catalog feed">
    {query && <div className="feed-heading"><h1>Results for “{query}”</h1></div>}
    <div className="catalog-controls">
      <div className="chips" aria-label="Choose a video feed">
        {['For you', 'Latest', ...subjects].map(item =>
          <button key={item} type="button" className={`chip ${filter === item ? 'selected' : ''}`} onClick={() => chooseFilter(item)}>{item}</button>
        )}
      </div>
    </div>
    {loading ? <div className="empty">Loading videos…</div>
      : error ? <div className="empty">{error}. Check your Supabase environment settings.</div>
      : visible.length === 0 ? <div className="empty-state"><div className="empty-icon"><SearchX size={28}/></div><h2>{query ? 'No matching videos' : 'No videos yet'}</h2><p>{query ? 'Try another search or topic.' : 'Videos from your community will appear here.'}</p></div>
      : <div className="video-grid">{visible.map(video => <Link href={`/watch/${video.id}`} className="video-card" key={video.id}>
        <div className="thumbnail">{video.poster_url ? <img src={video.poster_url} alt="" loading="lazy"/> : <div className="thumbnail-fallback">{video.subject}</div>}{video.duration_s && <span className="duration">{Math.floor(video.duration_s / 60)}:{String(video.duration_s % 60).padStart(2, '0')}</span>}</div>
        <div className="card-meta"><div className="creator-avatar">{video.uploader_name.slice(0, 1).toUpperCase()}</div><div><h3>{video.title}</h3><p>{video.uploader_name}</p><p>{new Date(video.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p></div></div>
      </Link>)}</div>}
  </div></AppShell>;
}

export default function Home() { return <Suspense><Catalog/></Suspense>; }
