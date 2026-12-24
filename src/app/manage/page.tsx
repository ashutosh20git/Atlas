'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Check, Eraser, EyeOff, Flag, RotateCcw, ShieldCheck, Trash2, X } from 'lucide-react';
import { reportReasons as reasons, StaffDialog, type StaffQuestion } from '@/components/dialogs';
import { useShell } from '@/components/shell-context';
import { useTitle } from '@/components/ui';
import { api, live, reason, send } from '@/lib/client';
import { ago } from '@/lib/format';
import type { Video } from '@/lib/types';

type Report = { id: string; video_id?: string | null; target_uid?: string | null; playlist_id?: string | null; title: string; comment_id?: string | null; parent_id?: string | null; comment?: string | null; reason: string; detail?: string; reporter_name: string; created_at: string; status: 'open' | 'resolved' | 'dismissed' };

export default function Manage() {
  const { profile, toast, confirm } = useShell();
  const admin = profile?.role === 'maintainer' || profile?.staff === 'admin';
  const [videos, setVideos] = useState<Video[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [tab, setTab] = useState<'videos' | 'reports'>('videos');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [question, setQuestion] = useState<StaffQuestion | null>(null);
  useTitle('Moderation');
  useEffect(() => {
    Promise.all([api('/api/manage'), live ? api('/api/reports') : { reports: [] }])
      .then(([one, two]) => { setVideos(one.videos); setNext(one.next || null); setReports(two.reports); })
      .catch(cause => setMessage(reason(cause, 'This page did not load. Try again.'))).finally(() => setLoading(false));
  }, []);
  async function more() {
    try { const page = await api(`/api/manage?before=${encodeURIComponent(next!)}`); setVideos(all => [...all, ...page.videos]); setNext(page.next || null); }
    catch (cause) { toast(reason(cause, 'Could not load more videos.')); }
  }
  async function action(id: string, value: string) {
    if (value === 'remove') { setQuestion({ title: 'Remove this video?', text: 'It disappears for everyone, including its creator. You cannot undo this.', yes: 'Remove video', reason: true, run: given => change(id, value, given) }); return; }
    try { await change(id, value); } catch (cause) { toast(reason(cause, 'Update failed')); }
  }
  async function change(id: string, value: string, given = {}) {
    const result = await send(`/api/videos/${id}/manage`, 'PATCH', { action: value, ...given });
    setVideos(all => all.map(video => video.id === id ? { ...video, status: result.status } : video)); if (value !== 'restore') setReports(all => all.map(item => item.video_id === id && item.status === 'open' && (value === 'remove' || !item.comment_id) ? { ...item, status: 'resolved' } : item)); toast(value === 'hide' ? 'Video hidden' : value === 'restore' ? 'Video restored' : 'Video removed');
  }
  async function settle(report: Report, status: Report['status']) {
    try { await send(`/api/reports/${report.id}`, 'PATCH', { status }); setReports(all => all.map(item => item.id === report.id ? { ...item, status } : item)); }
    catch (cause) { toast(reason(cause, 'Update failed')); }
  }
  async function removeComment(report: Report) {
    if (!await confirm({ title: 'Delete this comment?', text: report.comment || '', yes: 'Delete comment' })) return;
    try { await send(`/api/videos/${report.video_id}/comments/${report.comment_id}${report.parent_id ? `?parent=${report.parent_id}` : ''}`, 'DELETE'); toast('Comment deleted'); await settle(report, 'resolved'); }
    catch (cause) { toast(reason(cause, 'Could not delete the comment.')); }
  }
  const clearProfile = (report: Report) => setQuestion({
    title: `Clear the profile of ${report.title}?`, yes: 'Clear profile', reason: true,
    text: 'The pictures, the description, the links and the topics go away. The account, its name and its videos stay.',
    run: async given => { await send(`/api/agents/${report.target_uid}`, 'PATCH', { action: 'clear', ...given }); toast('The profile is cleared'); await settle(report, 'resolved'); },
  });
  const closeList = (report: Report) => setQuestion({
    title: `Close “${report.title}”?`, yes: 'Close it', reason: true, text: 'It leaves Knowledge, and only its owner still sees it. The videos stay.',
    run: async given => { await send(`/api/manage/${report.playlist_id}`, 'PATCH', { kind: 'playlist', action: 'close', ...given }); setReports(all => all.map(item => item.playlist_id === report.playlist_id ? { ...item, status: 'resolved' } : item)); toast('Closed'); },
  });
  const open = reports.filter(report => report.status === 'open');
  const controls = (video: Video) => <>
    {video.status === 'ready' && <button type="button" onClick={() => void action(video.id, 'hide')}><EyeOff size={16}/> Hide</button>}
    {video.status === 'hidden' && <button type="button" onClick={() => void action(video.id, 'restore')}><RotateCcw size={16}/> Restore</button>}
    {video.status !== 'removed' && <button type="button" onClick={() => void action(video.id, 'remove')}><Trash2 size={16}/> Remove</button>}</>;
  return <div className="manage-page"><div className="eyebrow">MAINTAINER TOOLS</div><h1><ShieldCheck size={30}/> Moderation</h1><p>Review uploads and control what is visible in the library.</p>
    {message && <div className="form-error" role="alert">{message}</div>}
    {live && !message && <div className="tab-bar" role="tablist" aria-label="Moderation"><button type="button" role="tab" aria-selected={tab === 'videos'} onClick={() => setTab('videos')}>Videos</button><button type="button" role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>Reports{open.length > 0 && ` (${open.length})`}</button></div>}
    {loading ? <div className="skeleton block"/> : tab === 'videos' ? <><div className="manage-list">{videos.map(video => <div className="manage-row" key={video.id}><div><Link href={`/watch/${video.id}`}><strong>{video.title}</strong></Link><p>{video.uploader_name} · {video.visibility && video.visibility !== 'public' && `${video.visibility} · `}{video.status}</p></div><div className="manage-actions">{controls(video)}</div></div>)}</div>{next && <button type="button" className="secondary-button" onClick={() => void more()}>Show more</button>}</>
      : !reports.length ? <p className="muted">No reports.</p> : <div className="manage-list">{[...open, ...reports.filter(report => report.status !== 'open')].map(report => {
        const video = videos.find(item => item.id === report.video_id);
        return <div className="manage-row" key={report.id}><div><strong><Flag size={14}/> {reasons[report.reason] || report.reason}</strong>
          <p>{report.target_uid ? <>Account <Link href={`/channel/${report.target_uid}`}>“{report.title}”</Link></> : report.playlist_id ? <>Playlist <Link href={`/playlist/${report.playlist_id}`}>“{report.title}”</Link></> : <>{report.comment ? 'Comment on' : 'Video'} <Link href={`/watch/${report.video_id}`}>“{report.title}”</Link></>} · reported by {report.reporter_name} {ago(report.created_at)}{report.status !== 'open' && ` · ${report.status}`}</p>
          {report.comment && <blockquote>{report.comment}</blockquote>}{report.detail && <p>Details: {report.detail}</p>}</div>
          {report.status === 'open' && <div className="manage-actions">{report.target_uid ? <><button type="button" onClick={() => clearProfile(report)}><Eraser size={16}/> Clear profile</button>{admin && <Link href={`/accounts?id=${report.target_uid}`}>Open account</Link>}</> : report.playlist_id ? <button type="button" onClick={() => closeList(report)}><EyeOff size={16}/> Close</button> : report.comment_id ? <button type="button" onClick={() => void removeComment(report)}><Trash2 size={16}/> Delete comment</button> : video && controls(video)}
            <button type="button" onClick={() => void settle(report, 'resolved')}><Check size={16}/> Resolve</button><button type="button" onClick={() => void settle(report, 'dismissed')}><X size={16}/> Dismiss</button></div>}</div>;
      })}</div>}
    <StaffDialog question={question} onClose={() => setQuestion(null)}/>
  </div>;
}
