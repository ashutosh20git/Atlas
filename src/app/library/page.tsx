'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight, Clapperboard, Clock, History, ListVideo, Plus, ThumbsUp } from 'lucide-react';
import { useShell } from '@/components/shell-context';
import { Avatar } from '@/components/ui';
import { CardSkeletons, VideoCard } from '@/components/VideoCard';
import { Personal, PlaylistGrid } from '@/components/VideoLists';
import { api } from '@/lib/client';
import { useFeed } from '@/lib/feed';
import type { Playlist } from '@/lib/types';

function Shelf({ href, title, icon, url, empty }: { href: string; title: string; icon: React.ReactNode; url: string; empty: string }) {
  const { page, error, retry } = useFeed(url);
  return <section className="shelf"><header><h2>{icon} {title}</h2>{!!page?.videos.length && <Link href={href}>See all <ChevronRight size={16}/></Link>}</header>
    {error ? <p className="muted">This did not load. <button type="button" className="text-link" onClick={retry}>Try again</button></p> : !page ? <CardSkeletons count={4}/>
      : page.videos.length ? <div className="video-grid shelf-grid">{page.videos.slice(0, 6).map((video, i) => <VideoCard key={video.id} video={video} index={i}/>)}</div> : <p className="muted">{empty}</p>}
  </section>;
}

function You() {
  const { profile, newPlaylist } = useShell();
  const [lists, setLists] = useState<Playlist[] | null>(null);
  useEffect(() => { api('/api/playlists').then(data => setLists(data.playlists)).catch(() => setLists([])); }, []);
  return <div className="catalog">
    <div className="you-head"><Avatar accountId={profile!.id} name={profile!.display_name} src={profile!.avatar_url} size={72}/><div><h1>{profile!.display_name}</h1><p>{profile!.handle && `@${profile!.handle} · `}<Link href={`/channel/${profile!.id}`} className="text-link">View channel</Link></p></div>
      <Link href="/studio" className="pill"><Clapperboard size={18}/> Creator Studio</Link></div>
    <Shelf href="/history" title="History" icon={<History size={20}/>} url="/api/library/history" empty="Videos you watch appear here."/>
    <section className="shelf"><header><h2><ListVideo size={20}/> Playlists</h2><div className="button-row"><button type="button" className="pill" onClick={() => newPlaylist()}><Plus size={17}/> New playlist</button>{!!lists?.length && <Link href="/playlists">See all <ChevronRight size={16}/></Link>}</div></header>{!lists ? <div className="skeleton line"/> : lists.length ? <PlaylistGrid playlists={lists.slice(0, 6)}/> : <p className="muted">Group videos that belong together, then play them one after another.</p>}</section>
    <Shelf href="/later" title="Watch later" icon={<Clock size={20}/>} url="/api/library/later" empty="Save videos to watch another time."/>
    <Shelf href="/liked" title="Liked videos" icon={<ThumbsUp size={20}/>} url="/api/library/liked" empty="Videos you like appear here."/>
  </div>;
}

export default function Page() { return <Personal title="You" why="Sign in to see your history, playlists and saved videos."><You/></Personal>; }
