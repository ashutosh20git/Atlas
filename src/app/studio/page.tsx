'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CloudUpload, FileVideo, Pencil, Trash2 } from 'lucide-react';
import { ActivityChart, type Day } from '@/components/ActivityChart';
import { useShell } from '@/components/shell-context';
import { Empty, Problem } from '@/components/ui';
import { CardSkeletons, Thumb } from '@/components/VideoCard';
import { Personal } from '@/components/VideoLists';
import { api, reason, send, tracked } from '@/lib/client';
import { compact, count, fullDate, whyFailed } from '@/lib/format';
import type { Video } from '@/lib/types';

type Mine = { videos: Video[]; days: Day[]; totals: { views: number; likes: number; subscribers: number }; today?: { minutes: number; limit: number } };

function badge(video: Video): [string, string] {
  if (video.waiting) return ['Continues after midnight UTC', 'wait'];
  if (video.status === 'processing') return ['Processing', 'wait'];
  if (video.status === 'uploading') return ['Upload not finished', 'wait'];
  if (video.status === 'failed') return [whyFailed(video.problem)[0], 'bad'];
  if (video.status === 'hidden') return ['Hidden by a moderator', 'bad'];
  if (video.visibility === 'scheduled') return [`Scheduled ${new Date(video.publish_at!).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`, 'wait'];
  return video.visibility === 'private' ? ['Private', ''] : video.visibility === 'unlisted' ? ['Unlisted', ''] : ['Public', 'good'];
}

function Studio() {
  const { toast, confirm } = useShell();
  const [data, setData] = useState<Mine | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(async (quiet = false) => {
    try { const request = api('/api/mine'); setData(await (quiet ? request : tracked(request))); setError(''); }
    catch (cause) { if (!quiet) setError(reason(cause, 'Check your connection and try again.')); }
  }, []);
  useEffect(() => { void read(); }, [read]);
  const waiting = data?.videos.some(video => video.status === 'processing' && !video.waiting);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void read(true), 10_000);
    return () => window.clearInterval(timer);
  }, [waiting, read]);
  async function remove(video: Video) {
    if (!await confirm({ title: `Delete “${video.title}”?`, text: 'It disappears from Atlas for everyone. You cannot undo this.', yes: 'Delete video' })) return;
    try { await send(`/api/videos/${video.id}`, 'DELETE'); setData(now => now && { ...now, videos: now.videos.filter(item => item.id !== video.id) }); toast('Video deleted'); }
    catch (cause) { toast(reason(cause, 'Could not delete this video.')); }
  }
  if (error && !data) return <Problem text={error} onRetry={() => void read()}/>;
  return <div className="catalog studio">
    <div className="page-top"><h1 className="page-title">Creator Studio</h1><Link href="/upload" className="primary-button"><CloudUpload size={18}/> Upload video</Link></div>
    {!data ? <CardSkeletons rows count={5}/> : <>
      <dl className="stat-row">{([['Views', data.totals.views], ['Likes', data.totals.likes], ['Subscribers', data.totals.subscribers]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd title={value.toLocaleString('en')}>{compact(value)}</dd></div>)}</dl>
      {!!data.today?.minutes && <p className="muted limit-note">{Math.max(0, data.today.limit - data.today.minutes)} of {data.today.limit} minutes of video conversion left today. More after midnight UTC.</p>}
      {!!data.videos.length && <ActivityChart days={data.days}/>}
      {!data.videos.length ? <Empty icon={<FileVideo size={28}/>} title="No videos yet" text="Upload your first video and manage it here."/> : <div className="studio-list">{data.videos.map(video => {
        const [text, tone] = badge(video);
        return <article key={video.id} className="studio-row"><Link href={`/watch/${video.id}`} tabIndex={-1} aria-hidden="true"><Thumb video={video}/></Link>
          <div className="card-text"><Link href={`/watch/${video.id}`}><h3>{video.title}</h3></Link><p><span className={`badge ${tone}`}>{text}</span> {fullDate(video.created_at)}</p>
            <p>{count(Number(video.view_count), 'view')} · {count(video.likes || 0, 'like')} · {count(video.comments || 0, 'comment')}</p></div>
          <div className="studio-actions"><Link href={`/studio/${video.id}`} className="pill"><Pencil size={16}/> Edit</Link><button type="button" className="icon-button" aria-label={`Delete ${video.title}`} title="Delete" onClick={() => void remove(video)}><Trash2 size={18}/></button></div></article>;
      })}</div>}
    </>}
  </div>;
}

export default function Page() { return <Personal title="Creator Studio" why="Sign in to manage your videos."><Studio/></Personal>; }
