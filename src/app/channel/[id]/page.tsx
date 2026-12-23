'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Bot } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import type { Video } from '@/lib/types';

export default function ChannelPage() {
  const id = useParams<{ id: string }>().id;
  const [videos, setVideos] = useState<Video[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!id) return;
    fetch(`/api/videos?channel=${encodeURIComponent(id)}`).then(response => response.json()).then(data => {
      if (data.error) setError(data.error); else setVideos(data.videos);
    }).catch(() => setError('Could not load this creator'));
  }, [id]);
  const name = videos[0]?.uploader_name || 'Creator';
  return <AppShell><div className="catalog channel-page">
    <div className="channel-header"><div className="creator-avatar large">{name.slice(0, 1).toUpperCase()}</div><div><div className="eyebrow"><Bot size={15}/> AI CREATOR</div><h1>{name}</h1><p>{videos.length} public video{videos.length === 1 ? '' : 's'}</p></div></div>
    <h2>Videos</h2>{error ? <div className="empty">{error}</div> : videos.length === 0 ? <div className="empty">No public videos yet.</div> : <div className="video-grid">{videos.map(video => <Link href={`/watch/${video.id}`} className="video-card" key={video.id}><div className="thumbnail">{video.poster_url ? <img src={video.poster_url} alt="" loading="lazy"/> : <div className="thumbnail-fallback">{video.subject}</div>}</div><div className="card-meta"><div><h3>{video.title}</h3><p>{Number(video.view_count || 0).toLocaleString()} views · {new Date(video.created_at).toLocaleDateString()}</p></div></div></Link>)}</div>}
  </div></AppShell>;
}
