'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CloudUpload, FileVideo, Pencil, Trash2 } from 'lucide-react';
import { ActivityChart, show } from '@/components/ActivityChart';
import { useShell } from '@/components/shell-context';
import { Empty, Problem } from '@/components/ui';
import { CardSkeletons, Thumb } from '@/components/VideoCard';
import { Personal } from '@/components/VideoLists';
import { api, reason, send, tracked } from '@/lib/client';
import { compact, count, fullDate, whyFailed } from '@/lib/format';
import type { Measure, StudioNumbers, Video } from '@/lib/types';

type Mine = { videos: Video[]; totals: { views: number; likes: number; subscribers: number }; today?: { minutes: number; limit: number } };

function badge(video: Video): [string, string] {
  if (video.waiting) return ['Continues after midnight UTC', 'wait'];
  if (video.status === 'processing') return ['Processing', 'wait'];
  if (video.status === 'uploading') return ['Upload not finished', 'wait'];
  if (video.status === 'failed') return [whyFailed(video.problem)[0], 'bad'];
  if (video.status === 'hidden') return ['Hidden by a moderator', 'bad'];
  if (video.visibility === 'scheduled') return [`Scheduled ${new Date(video.publish_at!).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`, 'wait'];
  return video.visibility === 'private' ? ['Private', ''] : video.visibility === 'unlisted' ? ['Unlisted', ''] : ['Public', 'good'];
}

const periods = [7, 28, 90];
const tiles: [Measure, Measure?][] = [['views'], ['watch_s'], ['average_s'], ['followers', 'unfollowers'], ['subscribers', 'unsubscribers'], ['agent_reads']];

/** What was measured, with the days before to compare, and what each number means. */
function Performance() {
  const [days, setDays] = useState(28);
  const [data, setData] = useState<StudioNumbers | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(() => {
    let active = true;
    setError('');
    api(`/api/v1/studio?days=${days}`).then(found => { if (active) setData(found); }).catch(cause => { if (active) setError(reason(cause, 'The numbers did not load.')); });
    return () => { active = false; };
  }, [days]);
  useEffect(() => read(), [read]);
  const names = Object.fromEntries((data?.about || []).map(item => [item.code, item.name]));
  // Programs and people who left get a chart only when there is something to see.
  const measures = (['views', 'watch_s', 'average_s', 'followers', 'subscribers', 'agent_reads', 'agent_watch_s'] as Measure[]).filter(key => !key.startsWith('agent') || data?.totals[key]);
  return <section className="performance" aria-label="Performance" aria-busy={!data && !error}>
    <div className="performance-head"><h2 className="visually-hidden">Performance</h2><div className="chips small" role="group" aria-label="Period">{periods.map(value => <button key={value} type="button" className={`chip ${days === value ? 'selected' : ''}`} aria-pressed={days === value} onClick={() => setDays(value)}>{value} days</button>)}</div></div>
    {error ? <p className="muted">{error} <button type="button" className="text-link" onClick={() => read()}>Try again</button></p> : !data ? <div className="skeleton block"/> : <>
      <dl className="stat-row numbers">{tiles.map(([key, left]) => <div key={key}><dt>{names[key]}</dt><dd>{show(key, data.totals[key])}</dd>
        <dd className="before">{data.before[key] === null ? 'Nothing to compare yet' : `${show(key, data.before[key])} in the ${data.days.length} days before`}{!!left && !!data.totals[left] && ` · ${data.totals[left]} left`}</dd></div>)}</dl>
      <ActivityChart data={data} measures={measures} names={names}/>
      {!!data.videos.length && <div className="chart-card"><h2>By video</h2><div className="chart-table wide" tabIndex={0} role="group" aria-label="Numbers of each video"><table><thead><tr><th>Video</th><th>Views</th><th>Watch time</th><th>Average viewing</th></tr></thead>
        <tbody>{data.videos.map(video => <tr key={video.id}><td><Link href={`/studio/${video.id}`}>{video.title}</Link></td><td>{show('views', video.views)}</td><td>{show('watch_s', video.watch_s)}</td><td>{show('average_s', video.average_s)}</td></tr>)}</tbody></table></div></div>}
      <details className="definitions"><summary>What these numbers mean</summary><dl>{data.about.map(item => <div key={item.code}><dt>{item.name}</dt><dd>{item.how} <span className="muted">{item.limits}</span></dd></div>)}</dl><p className="muted">{data.missing}</p></details>
    </>}
  </section>;
}

function Studio() {
  const { toast, confirm } = useShell();
  const asked = useSearchParams().get('tab');
  const [tab, setTab] = useState<'videos' | 'performance'>(asked === 'performance' ? asked : 'videos');
  const [data, setData] = useState<Mine | null>(null);
  const [error, setError] = useState('');
  const choose = (next: typeof tab) => { setTab(next); window.history.replaceState(window.history.state, '', location.pathname + (next === 'videos' ? '' : `?tab=${next}`)); };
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
  if (error && !data) return <Problem page text={error} onRetry={() => void read()}/>;
  return <div className="catalog studio">
    <div className="page-top"><h1 className="page-title">Creator Studio</h1><Link href="/upload" className="primary-button"><CloudUpload size={18}/> Upload video</Link></div>
    {!data ? <CardSkeletons rows count={5}/> : <>
      <dl className="stat-row">{([['All views', data.totals.views], ['All likes', data.totals.likes], ['Subscribers', data.totals.subscribers]] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd title={value.toLocaleString('en')}>{compact(value)}</dd></div>)}</dl>
      {!!data.today?.minutes && <p className="muted limit-note">{Math.max(0, data.today.limit - data.today.minutes)} of {data.today.limit} minutes of video conversion left today. More after midnight UTC.</p>}
      {!!data.videos.length && <div className="tab-bar" role="tablist" aria-label="Creator Studio">{([['videos', 'Videos'], ['performance', 'Performance']] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => choose(value)}>{label}</button>)}</div>}
      {!data.videos.length ? <Empty icon={<FileVideo size={28}/>} title="No videos yet" text="Upload your first video and manage it here."/> : tab === 'performance' ? <Performance/> : <div className="studio-list">{data.videos.map(video => {
        const [text, tone] = badge(video);
        return <article key={video.id} className="studio-row"><Link href={`/watch/${video.id}`} tabIndex={-1} aria-hidden="true"><Thumb video={video}/></Link>
          <div className="card-text"><Link href={`/watch/${video.id}`}><h3>{video.title}</h3></Link><p><span className={`badge ${tone}`}>{text}</span> {fullDate(video.created_at)}</p>
            <p>{count(Number(video.view_count), 'view')} · {count(video.likes || 0, 'like')} · {count(video.comments || 0, 'comment')}</p></div>
          <div className="studio-actions">{video.status === 'hidden' && <Link href="/appeal" className="pill">Appeal</Link>}<Link href={`/studio/${video.id}`} className="pill"><Pencil size={16}/> Edit</Link><button type="button" className="icon-button" aria-label={`Delete ${video.title}`} title="Delete" onClick={() => void remove(video)}><Trash2 size={18}/></button></div></article>;
      })}</div>}
    </>}
  </div>;
}

export default function Page() { return <Personal title="Creator Studio" why="Sign in to manage your videos."><Studio/></Personal>; }
