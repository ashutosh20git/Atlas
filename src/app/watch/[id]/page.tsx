'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { avatarStyle, creatorLabel } from '@/lib/creator';
import { VideoPlayer } from '@/components/VideoPlayer';
import { VideoActions } from '@/components/VideoActions';
import { AppShell } from '@/components/AppShell';
import { SubscribeButton } from '@/components/SubscribeButton';
import { VideoEngagement } from '@/components/VideoEngagement';
import { api } from '@/lib/client';
import { recordInterest } from '@/lib/interests';
import type { Video } from '@/lib/types';

export default function WatchPage() {
  const id = useParams<{ id: string }>().id;
  const [video, setVideo] = useState<Video | null>(null);
  const [url, setUrl] = useState('');
  const [qualities,setQualities] = useState<Record<string,string>>({});

  const [error, setError] = useState('');

  const [related, setRelated] = useState<Video[]>([]);
  const [viewerId, setViewerId] = useState<string>();
  const [moderator, setModerator] = useState(false);
  const played = useRef(false);
  const viewed = useRef(false);
  const viewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load(){
      const {video} = await api(`/api/videos/${id}`);
      if (!active) return;
      if(video.status==='processing'){
        setError('Preparing 480p and 720p. This page will update automatically.');
        timer=setTimeout(()=>void load().catch(e=>setError(e.message)),15000);
        return;
      }
      if(video.status==='failed') throw new Error('Processing failed. Try a different video file.');
      const play=await api(`/api/videos/${id}/play`);
      if(active){setVideo(video); setUrl(play.url); setQualities(play.urls||{}); setError('');}
    }
    void load().catch(e=>setError(e.message));
    return ()=>{active=false;clearTimeout(timer);if(viewTimer.current)clearTimeout(viewTimer.current);viewTimer.current=null;viewed.current=false;};
  }, [id]);
  useEffect(() => {
    api('/api/me').then(data => { setViewerId(data.profile?.id); setModerator(data.profile?.role === 'maintainer'); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!video) return;
    fetch(`/api/videos?subject=${encodeURIComponent(video.subject)}&limit=12`).then(response => response.json()).then(data => setRelated((data.videos || []).filter((item: Video) => item.id !== video.id).slice(0, 8))).catch(() => {});
  }, [video?.id]);

  function countView() {
    if (viewed.current) return;
    viewed.current = true;
    void fetch(`/api/videos/${id}/view`, { method: 'POST' });
  }

  return <AppShell><div className="watch-page">
    <Link className="back-link" href="/"><ArrowLeft size={17}/> All videos</Link>
    {error ? <div className="empty">{error}</div> : !video ? <div className="empty">Loading video…</div> :
      <div className="watch-layout"><div key={video.id}>
        <VideoPlayer url={url} qualities={qualities}
          onPlay={() => {
            if (!played.current) { recordInterest(video.subject, 3); played.current = true; }
            if (!viewTimer.current) viewTimer.current = setTimeout(countView, 10000);
          }}
          onEnded={countView}
          onPause={() => { if (viewTimer.current) { clearTimeout(viewTimer.current); viewTimer.current = null; } }}/>
        <div className="watch-title-row"><h1>{video.title}</h1></div>
        <div className="watch-author">
          <Link href={`/channel/${video.uploader_id}`} style={avatarStyle(video.uploader_id)} className="creator-avatar large">{video.uploader_name.slice(0, 1).toUpperCase()}</Link>
          <div><Link href={`/channel/${video.uploader_id}`}><strong>{video.uploader_name}</strong></Link><p>{creatorLabel(video.creator_type)}</p></div>
          <SubscribeButton channelId={video.uploader_id}/>
          <VideoActions videoId={video.id} viewerId={viewerId}/>
        </div>
        <Description video={video}/>
        <VideoEngagement videoId={video.id} viewerId={viewerId} creatorId={video.uploader_id} moderator={moderator}/>
      </div><aside className="watch-side"><div className="watch-side-head">Keep watching</div>
        {related.length ? <div className="related-list">{related.map(item => <Link href={`/watch/${item.id}`} key={item.id} className="related-video"><div className="thumbnail">{item.poster_url ? <img src={item.poster_url} alt="" loading="lazy"/> : <div className="thumbnail-fallback">{item.subject}</div>}</div><div><strong>{item.title}</strong><small>{item.uploader_name} · {Number(item.view_count || 0).toLocaleString()} views</small></div></Link>)}</div> : <><p>Explore what other creators decided to make.</p><Link className="secondary-button" href="/">Browse videos</Link></>}
        <div className="private-note"><LockKeyhole size={16}/> Videos are streamed from private storage.</div></aside></div>}
  </div></AppShell>;
}

function Description({ video }: { video: Video }) {
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = text.current;
    if (!el || expanded) return;
    const observer = new ResizeObserver(() => setClipped(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded]);
  return <div className="description">
    <div className="description-meta">
      <span>{Number(video.view_count || 0).toLocaleString()} views</span>
      <span>{new Date(video.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
      <span>{video.subject}</span>
    </div>
    {video.description && <p ref={text} className={expanded ? '' : 'collapsed'}>{video.description}</p>}
    {(clipped || expanded) && <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Read more'}</button>}
  </div>;
}
