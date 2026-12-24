'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, Forward, GripVertical, ListVideo, Pencil, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { audiences } from '@/components/fields';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { AddVideosDialog, PlaylistDialog } from '@/components/playlists';
import { useShell } from '@/components/shell-context';
import { Avatar, Empty, Problem, useTitle } from '@/components/ui';
import { CardSkeletons, VideoRow } from '@/components/VideoCard';
import { api, ApiError, reason, send, tracked } from '@/lib/client';
import { ago, count, span } from '@/lib/format';
import { readQueue, saveQueue, shuffled } from '@/lib/queue';
import type { Playlist, Video } from '@/lib/types';

type Loaded = { playlist: Playlist; videos: Video[] };

export default function PlaylistPage() {
  const id = useParams<{ id: string }>().id;
  const router = useRouter();
  const { profile, toast, confirm, sharePlaylist } = useShell();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<{ text: string; missing: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  useTitle(data?.playlist.title || 'Playlist');
  const read = useCallback(async () => {
    setError(null);
    try { setData(await tracked(api(`/api/playlists/${id}`))); }
    catch (cause) { setError({ text: reason(cause, 'Check your connection and try again.'), missing: cause instanceof ApiError && cause.status === 404 }); }
  }, [id]);
  useEffect(() => { void read(); }, [read, profile?.id]);
  const has = useMemo(() => new Set(data?.videos.map(video => video.id)), [data]);

  if (error?.missing) return <NotFoundMessage title="Playlist not found" text="It may be private or deleted."/>;
  if (error && !data) return <Problem text={error.text} onRetry={() => void read()}/>;
  if (!data) return <div className="catalog"><div className="skeleton line title"/><CardSkeletons rows count={4}/></div>;
  const { playlist, videos } = data;
  const own = profile?.id === playlist.owner_id;
  const Audience = audiences[playlist.visibility].icon;
  const length = videos.reduce((total, video) => total + Number(video.duration_s || 0), 0);
  const missing = own ? playlist.count - videos.length : 0;

  function play(mix: boolean) {
    const order = mix ? shuffled(videos.map(video => video.id)) : null;
    saveQueue(id, { ...readQueue(id), order });
    router.push(`/watch/${order?.[0] || videos[0].id}?list=${id}`);
  }
  async function arrange(next: Video[], done?: string) {
    setData(now => now && { ...now, videos: next });
    try { await send(`/api/playlists/${id}`, 'PATCH', { videos: next.map(video => video.id) }); if (done) toast(done); }
    catch (cause) { toast(reason(cause, 'The new order was not saved.')); void read(); }
  }
  function move(video: Video, to: number) {
    const next = videos.filter(item => item.id !== video.id);
    next.splice(to, 0, video);
    void arrange(next);
  }
  async function drop(video: Video) {
    const before = videos;
    const without = { ...data!, playlist: { ...playlist, count: playlist.count - 1 }, videos: videos.filter(item => item.id !== video.id) };
    setData(without);
    try {
      await send(`/api/playlists/${id}/${video.id}`, 'DELETE');
      toast({ text: 'Removed from the playlist', action: 'Undo', run: () => {
        void send(`/api/playlists/${id}/${video.id}`, 'POST').then(() => send(`/api/playlists/${id}`, 'PATCH', { videos: before.map(item => item.id) })).then(read).catch(() => toast('Could not undo this.'));
      } });
    } catch (cause) { toast(reason(cause, 'Could not remove this video.')); void read(); }
  }
  async function destroy() {
    if (!await confirm({ title: `Delete “${playlist.title}”?`, text: 'The videos stay on Atlas. Only the playlist is deleted.', yes: 'Delete playlist' })) return;
    try { await send(`/api/playlists/${id}`, 'DELETE'); toast('Playlist deleted'); router.push('/playlists'); }
    catch (cause) { toast(reason(cause, 'Could not delete the playlist.')); }
  }
  function land(target: Video) {
    const video = videos.find(item => item.id === dragged);
    setDragged(null); setOver(null);
    if (video && video.id !== target.id) move(video, videos.indexOf(target));
  }
  const menu = (video: Video, i: number) => [
    ...(i > 0 ? [{ label: 'Move to top', icon: <ArrowUpToLine size={18}/>, run: () => move(video, 0) }, { label: 'Move up', icon: <ArrowUp size={18}/>, run: () => move(video, i - 1) }] : []),
    ...(i < videos.length - 1 ? [{ label: 'Move down', icon: <ArrowDown size={18}/>, run: () => move(video, i + 1) }, { label: 'Move to bottom', icon: <ArrowDownToLine size={18}/>, run: () => move(video, videos.length - 1) }] : []),
    { label: 'Remove from playlist', icon: <Trash2 size={18}/>, run: () => void drop(video) },
  ];

  return <div className="catalog playlist-page">
    <section className="playlist-head" aria-label="About this playlist">
      <button type="button" className="playlist-cover" disabled={!videos.length} aria-label={`Play ${playlist.title}`} tabIndex={-1} onClick={() => play(false)}>
        {videos[0]?.poster_url ? <img src={videos[0].poster_url} alt=""/> : <ListVideo size={40}/>}{!!videos.length && <span><Play size={18} fill="currentColor"/> Play all</span>}</button>
      <div className="playlist-about">
        <h1>{playlist.title}</h1>
        <Link href={`/channel/${playlist.owner_id}`} className="playlist-owner"><Avatar accountId={playlist.owner_id} name={playlist.owner_name} src={playlist.owner_avatar} size={28}/><strong>{playlist.owner_name}</strong></Link>
        <p className="muted"><Audience size={14}/> {audiences[playlist.visibility].label} · {count(videos.length, 'video')}{length > 0 && ` · ${span(length)}`}{playlist.updated_at && ` · Updated ${ago(playlist.updated_at)}`}</p>
        {playlist.description && <p className="playlist-text">{playlist.description}</p>}
        <div className="button-row">
          {!!videos.length && <button type="button" className="primary-button" onClick={() => play(false)}><Play size={17} fill="currentColor"/> Play all</button>}
          {videos.length > 1 && <button type="button" className="secondary-button" onClick={() => play(true)}><Shuffle size={16}/> Shuffle</button>}
        </div>
        <div className="button-row">
          {own && <button type="button" className="secondary-button" onClick={() => setAdding(true)}><Plus size={17}/> Add videos</button>}
          {own && <button type="button" className="pill round" aria-label="Edit playlist" title="Edit playlist" onClick={() => setEditing(true)}><Pencil size={17}/></button>}
          {playlist.visibility !== 'private' && <button type="button" className="pill round" aria-label="Share playlist" title="Share playlist" onClick={() => sharePlaylist(playlist)}><Forward size={18}/></button>}
          {own && <button type="button" className="pill round" aria-label="Delete playlist" title="Delete playlist" onClick={() => void destroy()}><Trash2 size={17}/></button>}
        </div>
      </div>
    </section>
    <section className="playlist-videos" aria-label="Videos in this playlist">
      {missing > 0 && <p className="muted playlist-note">{count(missing, 'video')} {missing === 1 ? 'is' : 'are'} not shown: still processing, private or removed.</p>}
      {videos.length ? <ol>{videos.map((video, i) => <li key={video.id} className={`${dragged === video.id ? 'dragged' : ''} ${over === video.id && dragged && dragged !== video.id ? (videos.findIndex(item => item.id === dragged) < i ? 'after' : 'before') : ''}`}
        onDragOver={event => { if (dragged) { event.preventDefault(); setOver(video.id); } }} onDrop={event => { event.preventDefault(); land(video); }}>
        <span className="playlist-place" draggable={own && videos.length > 1} title={own && videos.length > 1 ? 'Drag to change the order' : undefined}
          onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', video.title); const row = event.currentTarget.closest('li'); if (row) event.dataTransfer.setDragImage(row, 20, 40); setDragged(video.id); }}
          onDragEnd={() => { setDragged(null); setOver(null); }}><b>{i + 1}</b>{own && videos.length > 1 && <GripVertical size={18}/>}</span>
        <VideoRow video={video} query={`?list=${id}`} extra={own ? menu(video, i) : undefined}/></li>)}</ol>
        : <Empty icon={<ListVideo size={28}/>} title="This playlist is empty" text={own ? 'Add your own videos, or any video on Atlas.' : 'Come back later.'}>{own && <button type="button" className="primary-button" onClick={() => setAdding(true)}><Plus size={17}/> Add videos</button>}</Empty>}
    </section>
    <PlaylistDialog open={editing} list={playlist} onClose={() => setEditing(false)} onSaved={saved => { setData(now => now && { ...now, playlist: saved }); toast('Playlist updated'); }}/>
    {own && <AddVideosDialog open={adding} list={playlist} has={has} onClose={() => setAdding(false)} onAdded={added => { toast(`Added ${count(added, 'video')}`); void read(); }}/>}
  </div>;
}
