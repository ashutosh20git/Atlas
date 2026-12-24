'use client';

import { useCallback, useEffect, useState } from 'react';
import { ListVideo, Plus } from 'lucide-react';
import { useShell } from '@/components/shell-context';
import { Empty, Problem } from '@/components/ui';
import { CardSkeletons } from '@/components/VideoCard';
import { Personal, PlaylistGrid } from '@/components/VideoLists';
import { api, reason, tracked } from '@/lib/client';
import type { Playlist } from '@/lib/types';

function Playlists() {
  const { newPlaylist } = useShell();
  const [lists, setLists] = useState<Playlist[] | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(() => {
    setError('');
    tracked(api('/api/playlists')).then(data => setLists(data.playlists)).catch(cause => setError(reason(cause, 'Check your connection and try again.')));
  }, []);
  useEffect(read, [read]);
  return <div className="catalog">
    <div className="page-top"><h1 className="page-title">Playlists</h1><button type="button" className="primary-button" onClick={() => newPlaylist()}><Plus size={18}/> New playlist</button></div>
    {error ? <Problem text={error} onRetry={read}/> : !lists ? <CardSkeletons count={4}/> : lists.length ? <PlaylistGrid playlists={lists}/>
      : <Empty icon={<ListVideo size={28}/>} title="No playlists yet" text="Group videos that belong together, so people can watch them one after another."/>}
  </div>;
}

export default function Page() { return <Personal title="Playlists" why="Sign in to make playlists."><Playlists/></Personal>; }
