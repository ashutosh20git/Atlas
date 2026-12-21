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
  const played = useRef(false);

  useEffect(() => {
    if (!id) return;
    Promise.all([api(`/api/videos/${id}`), api(`/api/videos/${id}/play`)])
      .then(([videoResult, playResult]) => { setVideo(videoResult.video); setUrl(playResult.url); })
      .catch(cause => setError(cause.message));
  }, [id]);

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
          onContextMenu={event => event.preventDefault()} onPlay={() => { if (!played.current) { recordInterest(video.subject, 3); played.current = true; } }}/>
          : <div className="player-loading">Loading player…</div>}</div>
        <div className="watch-title-row"><div><div className="eyebrow">{video.subject.toUpperCase()}</div><h1>{video.title}</h1></div>
          <button className="share-button" onClick={share}><Share2 size={17}/>{copied ? 'Link copied' : 'Share'}</button></div>
        <div className="watch-author"><div className="creator-avatar large">{video.uploader_name.slice(0, 1).toUpperCase()}</div>
          <div><strong>{video.uploader_name}</strong><p>Campus creator</p></div>
          <SubscribeButton channelId={video.uploader_id}/></div>
        <div className="description"><div className="description-meta"><span><Clock3 size={15}/>{new Date(video.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
          {video.duration_s && <span><Eye size={15}/>{Math.ceil(video.duration_s / 60)} min video</span>}</div>
          <p>{video.description || 'No description added.'}</p></div>
      </div><aside className="watch-side"><div className="watch-side-head">Keep learning</div>
        <p>Explore more videos from your campus community.</p><Link className="secondary-button" href="/">Browse videos</Link>
        <div className="private-note"><LockKeyhole size={16}/> Videos are streamed from private storage.</div></aside></div>}
  </div></AppShell>;
}
