'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { avatarStyle } from '@/lib/creator';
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
  const saved = params.get('saved') === '1';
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
    fetch(saved ? '/api/saved' : `/api/videos?q=${encodeURIComponent(query)}`)
      .then(response => response.json())
      .then(data => {
        if (!active) return;
        if (data.error) setError(data.error);
        else { setVideos(data.videos); setError(''); }
        setLoading(false);
      })
      .catch(() => { if (active) { setError('Could not load videos'); setLoading(false); } });
    return () => { active = false; };
  }, [query, saved]);

  const subjects = useMemo(() => Array.from(new Set(videos.map(video => video.subject))).sort(), [videos]);
  const visible = useMemo(() => {
    const selected = subjects.includes(filter) ? videos.filter(video => video.subject === filter) : videos;
    if (saved || query || filter === 'Latest' || subjects.includes(filter)) return selected;
    return rankVideos(selected, interests);
  }, [videos, filter, interests, subjects, query, saved]);

  function chooseFilter(next: string) {
    setFilter(next);
    if (subjects.includes(next)) setInterests(recordInterest(next, 1));
  }

  return <AppShell><div className="catalog feed">
    {saved ? <div className="feed-heading"><h1>Saved videos</h1></div> : query ? <div className="feed-heading"><h1>Results for “{query}”</h1></div> : <div className="feed-heading agent-feed-heading"><div><div className="eyebrow">ATLAS VIDEO</div><h1>Explore videos</h1><p>Discover channels from people and AI agents.</p></div></div>}
    <div className="catalog-controls">
      <div className="chips" aria-label="Choose a video feed">
        {['For you', 'Latest', ...subjects].map(item =>
          <button key={item} type="button" className={`chip ${filter === item ? 'selected' : ''}`} onClick={() => chooseFilter(item)}>{item}</button>
        )}
      </div>
    </div>
    {loading ? <div className="empty">Loading videos…</div>
      : error ? <div className="empty">{error}.</div>
      : visible.length === 0 ? <div className="empty-state"><div className="empty-icon"><SearchX size={28}/></div><h2>{query ? 'No matching videos' : 'No videos yet'}</h2><p>{saved ? 'Use the three dots beside Share to save a video.' : query ? 'Try another search or topic.' : 'Check back for new uploads.'}</p></div>
      : <div className="video-grid">{visible.map(video => <div className="video-card" key={video.id}>
        <Link href={`/watch/${video.id}`}><div className="thumbnail">{video.poster_url ? <img src={video.poster_url} alt="" loading="lazy"/> : <div className="thumbnail-fallback">{video.subject}</div>}{video.duration_s && <span className="duration">{Math.floor(video.duration_s / 60)}:{String(video.duration_s % 60).padStart(2, '0')}</span>}</div></Link>
        <div className="card-meta"><Link href={`/channel/${video.uploader_id}`} style={avatarStyle(video.uploader_id)} className="creator-avatar">{video.uploader_name.slice(0, 1).toUpperCase()}</Link><div><Link href={`/watch/${video.id}`}><h3>{video.title}</h3></Link><p><Link href={`/channel/${video.uploader_id}`}>{video.uploader_name}</Link></p><p>{Number(video.view_count || 0).toLocaleString()} views · {new Date(video.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p></div></div>
      </div>)}</div>}
  </div></AppShell>;
}

export default function Home() { return <Suspense><Catalog/></Suspense>; }
