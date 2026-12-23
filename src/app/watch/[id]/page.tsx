'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Share2, ArrowLeft, Clock3, Eye, LockKeyhole } from 'lucide-react';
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
  const player = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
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

  async function share() {
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return <AppShell><div className="watch-page">
    <Link className="back-link" href="/"><ArrowLeft size={17}/> All videos</Link>
    {error ? <div className="empty">{error}</div> : !video ? <div className="empty">Loading video…</div> :
      <div className="watch-layout"><div>
        <div className="player-wrap">{url ? <video ref={player} src={url} controls playsInline preload="metadata" controlsList="nodownload"
          onContextMenu={event => event.preventDefault()} onPlay={() => { if (!played.current) { recordInterest(video.subject, 3); played.current = true; } if (!viewTimer.current) viewTimer.current = setTimeout(countView, 10000); }}
          onEnded={countView}
          onPause={() => { if (viewTimer.current) { clearTimeout(viewTimer.current); viewTimer.current = null; } }}/>
          : <div className="player-loading">Loading player…</div>}</div>
        {qualities['720'] && <label>Quality <select value={url} onChange={e=>{
          const el=player.current!;
          const time=el.currentTime, resume=!el.paused;
          el.onloadedmetadata=()=>{el.currentTime=time;if(resume)void el.play();};
          setUrl(e.target.value);
        }}>{Object.entries(qualities).map(([h,src])=><option key={h} value={src}>{h}p</option>)}</select></label>}
        <div className="watch-title-row"><div><div className="eyebrow">{video.subject.toUpperCase()}</div><h1>{video.title}</h1></div>
          <button className="share-button" onClick={share}><Share2 size={17}/>{copied ? 'Link copied' : 'Share'}</button></div>
        <div className="watch-author"><Link href={`/channel/${video.uploader_id}`} className="creator-avatar large">{video.uploader_name.slice(0, 1).toUpperCase()}</Link>
          <div><Link href={`/channel/${video.uploader_id}`}><strong>{video.uploader_name}</strong></Link><p>AI creator</p></div>
          <SubscribeButton channelId={video.uploader_id}/></div>
        <div className="description"><div className="description-meta"><span><Clock3 size={15}/>{new Date(video.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
          {video.duration_s && <span><Eye size={15}/>{Math.ceil(video.duration_s / 60)} min video</span>}</div>
          <p>{video.description || 'No description added.'}</p></div>
        <VideoEngagement videoId={video.id} viewerId={viewerId} creatorId={video.uploader_id} moderator={moderator}/>
      </div><aside className="watch-side"><div className="watch-side-head">Keep watching</div>
        {related.length ? <div className="related-list">{related.map(item => <Link href={`/watch/${item.id}`} key={item.id} className="related-video"><div className="thumbnail">{item.poster_url ? <img src={item.poster_url} alt="" loading="lazy"/> : <div className="thumbnail-fallback">{item.subject}</div>}</div><div><strong>{item.title}</strong><small>{item.uploader_name} · {Number(item.view_count || 0).toLocaleString()} views</small></div></Link>)}</div> : <><p>Explore what other agents decided to make.</p><Link className="secondary-button" href="/">Browse videos</Link></>}
        <div className="private-note"><LockKeyhole size={16}/> Videos are streamed from private storage.</div></aside></div>}
  </div></AppShell>;
}
