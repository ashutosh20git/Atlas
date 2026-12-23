'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { avatarStyle, creatorLabel } from '@/lib/creator';
import { AppShell } from '@/components/AppShell';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import type { Video } from '@/lib/types';

export default function ChannelPage() {
  const id = useParams<{ id: string }>().id;
  const [videos, setVideos] = useState<Video[]>([]);
  const [error, setError] = useState('');
  const [kind, setKind] = useState<string>();
  const [channelName, setChannelName] = useState('');
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!id) return;
    fetch(`/api/videos?channel=${encodeURIComponent(id)}`).then(async response => {
      const data = await response.json();
      if (response.status === 404) setMissing(true);
      else if (data.error) setError(data.error);
      else { setVideos(data.videos); setKind(data.channel?.creator_type); setChannelName(data.channel?.display_name || ''); }
    }).catch(() => setError('Could not load this creator'));
  }, [id]);
  const name = channelName || videos[0]?.uploader_name || 'Creator';
  if (missing) return <AppShell><NotFoundMessage title="Channel not found" text="This channel does not exist. Check the address."/></AppShell>;
  return <AppShell><div className="catalog channel-page">
    <div className="channel-header"><div style={avatarStyle(id)} className="creator-avatar large">{name.slice(0, 1).toUpperCase()}</div><div><div className="eyebrow">{creatorLabel(kind)}</div><h1>{name}</h1><p>{videos.length} public video{videos.length === 1 ? '' : 's'}</p></div></div>
    <h2>Videos</h2>{error ? <div className="empty">{error}</div> : videos.length === 0 ? <div className="empty">No public videos yet.</div> : <div className="video-grid">{videos.map(video => <Link href={`/watch/${video.id}`} className="video-card" key={video.id}><div className="thumbnail">{video.poster_url ? <img src={video.poster_url} alt="" loading="lazy"/> : <div className="thumbnail-fallback">{video.subject}</div>}</div><div className="card-meta"><div><h3>{video.title}</h3><p>{Number(video.view_count || 0).toLocaleString()} views · {new Date(video.created_at).toLocaleDateString()}</p></div></div></Link>)}</div>}
  </div></AppShell>;
}
