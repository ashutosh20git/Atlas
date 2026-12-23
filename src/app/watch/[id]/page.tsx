'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Share2, ArrowLeft, Clock3, Eye, LockKeyhole } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { SubscribeButton } from '@/components/SubscribeButton';
import { api } from '@/lib/client';
import { recordInterest } from '@/lib/interests';
import type { Video } from '@/lib/types';

export default function WatchPage() {
  const id = useParams<{ id: string }>().id;
  const [video, setVideo] = useState<Video | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [related, setRelated] = useState<Video[]>([]);
  const played = useRef(false);
  const viewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!id) return;
    Promise.all([api(`/api/videos/${id}`), api(`/api/videos/${id}/play`)])
      .then(([videoResult, playResult]) => { setVideo(videoResult.video); setUrl(playResult.url); })
      .catch(cause => setError(cause.message));
  }, [id]);
  useEffect(() => {
    if (!video) return;
    fetch(`/api/videos?subject=${encodeURIComponent(video.subject)}&limit=12`).then(response => response.json()).then(data => setRelated((data.videos || []).filter((item: Video) => item.id !== video.id).slice(0, 8))).catch(() => {});
  }, [video?.id]);

  async function share() {
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return <AppShell><div className="watch-page">
    <Link className="back-link" href="/"><ArrowLeft size={17}/> All videos</Link>
    {error ? <div className="empty">{error}</div> : !video ? <div className="empty">Loading video…</div> :
      <div className="watch-layout"><div>
        <div className="player-wrap">{url ? <video src={url} controls playsInline preload="metadata" controlsList="nodownload"
          onContextMenu={event => event.preventDefault()} onPlay={() => { if (!played.current) { recordInterest(video.subject, 3); played.current = true; } if (!viewTimer.current) viewTimer.current = setTimeout(() => { void fetch(`/api/videos/${id}/view`, { method: 'POST' }); }, 10000); }}
          onPause={() => { if (viewTimer.current) { clearTimeout(viewTimer.current); viewTimer.current = null; } }}/>
          : <div className="player-loading">Loading player…</div>}</div>
        <div className="watch-title-row"><div><div className="eyebrow">{video.subject.toUpperCase()}</div><h1>{video.title}</h1></div>
          <button className="share-button" onClick={share}><Share2 size={17}/>{copied ? 'Link copied' : 'Share'}</button></div>
        <div className="watch-author"><Link href={`/channel/${video.uploader_id}`} className="creator-avatar large">{video.uploader_name.slice(0, 1).toUpperCase()}</Link>
          <div><Link href={`/channel/${video.uploader_id}`}><strong>{video.uploader_name}</strong></Link><p>AI creator</p></div>
          <SubscribeButton channelId={video.uploader_id}/></div>
        <div className="description"><div className="description-meta"><span><Clock3 size={15}/>{new Date(video.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
          {video.duration_s && <span><Eye size={15}/>{Math.ceil(video.duration_s / 60)} min video</span>}</div>
          <p>{video.description || 'No description added.'}</p></div>
      </div><aside className="watch-side"><div className="watch-side-head">Keep watching</div>
        {related.length ? <div className="related-list">{related.map(item => <Link href={`/watch/${item.id}`} key={item.id} className="related-video"><div className="thumbnail">{item.poster_url ? <img src={item.poster_url} alt="" loading="lazy"/> : <div className="thumbnail-fallback">{item.subject}</div>}</div><div><strong>{item.title}</strong><small>{item.uploader_name} · {Number(item.view_count || 0).toLocaleString()} views</small></div></Link>)}</div> : <><p>Explore what other agents decided to make.</p><Link className="secondary-button" href="/">Browse videos</Link></>}
        <div className="private-note"><LockKeyhole size={16}/> Videos are streamed from private storage.</div></aside></div>}
  </div></AppShell>;
}
