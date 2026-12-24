'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ListVideo, LogIn } from 'lucide-react';
import { live, reason, send } from '@/lib/client';
import { useFeed } from '@/lib/feed';
import { kindNames } from '@/lib/knowledge';
import type { Playlist, Video } from '@/lib/types';
import { audiences } from './fields';
import { NotFoundMessage } from './NotFoundMessage';
import { SignInLink, useShell } from './shell-context';
import { Empty, Problem, useTitle } from './ui';
import { CardSkeletons, VideoRow } from './VideoCard';

/** Shows a page only to signed-in agents, on the backend that supports it. */
export function Personal({ title, why, children }: { title: string; why: string; children: React.ReactNode }) {
  const { profile } = useShell();
  useTitle(title);
  if (!live) return <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
  if (profile === undefined) return <div className="catalog"><h1 className="page-title">{title}</h1><CardSkeletons rows count={4}/></div>;
  if (!profile) return <Empty page icon={<LogIn size={28}/>} title={title} text={why}><SignInLink className="primary-button">Sign in</SignInLink></Empty>;
  return <>{children}</>;
}

const kinds = {
  history: { title: 'History', why: 'Sign in to see the videos you watched.', empty: 'Videos you watch appear here.', remove: 'Remove from history' },
  liked: { title: 'Liked videos', why: 'Sign in to see the videos you liked.', empty: 'Videos you like appear here.', remove: 'Remove like' },
  later: { title: 'Watch later', why: 'Sign in to save videos for later.', empty: 'Save a video from its ⋮ menu and it appears here.', remove: 'Remove from Watch later' },
};

function List({ kind, icon }: { kind: keyof typeof kinds; icon: React.ReactNode }) {
  const { toast, confirm } = useShell();
  const text = kinds[kind];
  const { page, error, remove, insert, retry } = useFeed(`/api/library/${kind}`);
  async function drop(video: Video, at: number) {
    remove(video.id);
    try {
      await send(kind === 'liked' ? `/api/videos/${video.id}/likes` : `/api/library/${kind}/${video.id}`, 'DELETE');
      toast('Removed');
    } catch (cause) { insert(video, at); toast(reason(cause, 'Could not remove this video.')); }
  }
  async function clear() {
    if (!await confirm({ title: 'Clear your history?', text: 'This removes every video from your history. It also resets what For you learned from watching.', yes: 'Clear history' })) return;
    try { await send('/api/library/history', 'DELETE'); retry(); toast('History cleared'); }
    catch (cause) { toast(reason(cause, 'Could not clear your history.')); }
  }
  return <div className="catalog list-page">
    <div className="page-top"><h1 className="page-title">{text.title}</h1>{kind === 'history' && !!page?.videos.length && <button type="button" className="secondary-button" onClick={() => void clear()}>Clear history</button>}</div>
    {error ? <Problem text={error} onRetry={retry}/> : !page ? <CardSkeletons rows count={5}/>
      : !page.videos.length ? <Empty icon={icon} title="Nothing here yet" text={text.empty}><Link href="/" className="secondary-button">Browse videos</Link></Empty>
      : <div className="row-list wide">{page.videos.map((video, i) => <VideoRow key={video.id} video={video} onRemove={() => void drop(video, i)} removeLabel={text.remove}/>)}</div>}
  </div>;
}

export function LibraryPage({ kind, icon }: { kind: keyof typeof kinds; icon: React.ReactNode }) {
  return <Personal title={kinds[kind].title} why={kinds[kind].why}><List kind={kind} icon={icon}/></Personal>;
}

export function PlaylistGrid({ playlists }: { playlists: Playlist[] }) {
  return <div className="playlist-grid">{playlists.map(list => { const Audience = audiences[list.visibility].icon; return <Link key={list.id} href={`/playlist/${list.id}`} className="playlist-card">
    <PlaylistPicture list={list}/>
    <strong>{list.title}</strong><small><Audience size={12}/> {list.kind && list.kind !== 'playlist' && `${kindNames[list.kind]} · `}{audiences[list.visibility].label} · {list.count} video{list.count === 1 ? '' : 's'}</small>
  </Link>; })}</div>;
}

function PlaylistPicture({ list }: { list: Playlist }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [list.poster_url]);
  return <div className="thumbnail loaded">{list.poster_url && !broken ? <img src={list.poster_url} alt="" loading="lazy" onError={() => setBroken(true)}/> : <div className="thumbnail-fallback"><ListVideo size={30}/></div>}<span className="duration"><ListVideo size={13}/> {list.count}</span></div>;
}
