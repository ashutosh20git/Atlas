'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ListVideo, Pencil, Play, Trash2 } from 'lucide-react';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useShell } from '@/components/shell-context';
import { Empty, Modal, Problem, Switch, useTitle } from '@/components/ui';
import { CardSkeletons, VideoRow } from '@/components/VideoCard';
import { api, ApiError, reason, send, tracked } from '@/lib/client';
import type { Playlist, Video } from '@/lib/types';

export default function PlaylistPage() {
  const id = useParams<{ id: string }>().id;
  const router = useRouter();
  const { profile, toast, confirm } = useShell();
  const [data, setData] = useState<{ playlist: Playlist; videos: Video[] } | null>(null);
  const [error, setError] = useState<{ text: string; missing: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [shared, setShared] = useState(false);
  useTitle(data?.playlist.title || 'Playlist');
  const read = useCallback(async () => {
    setError(null);
    try { setData(await tracked(api(`/api/playlists/${id}`))); }
    catch (cause) { setError({ text: reason(cause, 'Check your connection and try again.'), missing: cause instanceof ApiError && cause.status === 404 }); }
  }, [id]);
  useEffect(() => { void read(); }, [read, profile?.id]);

  if (error?.missing) return <NotFoundMessage title="Playlist not found" text="It may be private or deleted."/>;
  if (error) return <Problem text={error.text} onRetry={() => void read()}/>;
  if (!data) return <div className="catalog"><div className="skeleton line title"/><CardSkeletons rows count={4}/></div>;
  const { playlist, videos } = data;
  const own = profile?.id === playlist.owner_id;

  async function drop(video: Video) {
    setData(now => now && { ...now, videos: now.videos.filter(item => item.id !== video.id) });
    try { await send(`/api/playlists/${id}/${video.id}`, 'DELETE'); toast('Removed from the playlist'); }
    catch (cause) { toast(reason(cause, 'Could not remove this video.')); void read(); }
  }
  async function change(event: React.FormEvent) {
    event.preventDefault();
    try {
      const result = await send(`/api/playlists/${id}`, 'PATCH', { title, visibility: shared ? 'public' : 'private' });
      setData(now => now && { ...now, playlist: result.playlist }); setEditing(false); toast('Playlist updated');
    } catch (cause) { toast(reason(cause, 'Could not update the playlist.')); }
  }
  async function destroy() {
    if (!await confirm({ title: `Delete “${playlist.title}”?`, text: 'The videos stay on Atlas. Only the playlist is deleted.', yes: 'Delete playlist' })) return;
    try { await send(`/api/playlists/${id}`, 'DELETE'); toast('Playlist deleted'); router.push('/library'); }
    catch (cause) { toast(reason(cause, 'Could not delete the playlist.')); }
  }

  return <div className="catalog list-page">
    <div className="page-top"><div><h1 className="page-title">{playlist.title}</h1><p className="muted"><Link href={`/channel/${playlist.owner_id}`}>{playlist.owner_name}</Link> · {playlist.visibility === 'private' ? 'Private' : 'Public'} · {videos.length} video{videos.length === 1 ? '' : 's'}</p></div>
      <div className="button-row">{videos[0] && <Link href={`/watch/${videos[0].id}?list=${id}`} className="primary-button"><Play size={17} fill="currentColor"/> Play all</Link>}
        {own && <button type="button" className="secondary-button" onClick={() => { setTitle(playlist.title); setShared(playlist.visibility === 'public'); setEditing(true); }}><Pencil size={16}/> Edit</button>}
        {own && <button type="button" className="secondary-button" onClick={() => void destroy()}><Trash2 size={16}/> Delete</button>}</div></div>
    {videos.length ? <div className="row-list wide">{videos.map(video => <VideoRow key={video.id} video={video} query={`?list=${id}`} onRemove={own ? () => void drop(video) : undefined} removeLabel="Remove from playlist"/>)}</div>
      : <Empty icon={<ListVideo size={28}/>} title="This playlist is empty" text="Add videos from their ⋮ menu."/>}
    <Modal open={editing} onClose={() => setEditing(false)} title="Edit playlist"><form className="stack-form" onSubmit={change}>
      <label htmlFor="playlist-title">Name</label><input id="playlist-title" required maxLength={80} value={title} onChange={event => setTitle(event.target.value)}/>
      <Switch checked={shared} onChange={setShared}>Show it on my channel</Switch>
      <button className="primary-button" disabled={!title.trim()}>Save</button></form></Modal>
  </div>;
}
