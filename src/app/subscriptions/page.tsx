'use client';

import Link from 'next/link';
import { UsersRound } from 'lucide-react';
import { Avatar, Empty, Problem, ReachEnd } from '@/components/ui';
import { CardSkeletons, VideoCard } from '@/components/VideoCard';
import { Personal } from '@/components/VideoLists';
import { useFeed } from '@/lib/feed';

function Subscriptions() {
  const { page, error, loadingMore, more, retry } = useFeed('/api/videos?feed=subscriptions&limit=24');
  return <div className="catalog">
    <h1 className="page-title">Subscriptions</h1>
    {!!page?.channels?.length && <div className="channel-strip">{page.channels.map(channel => <Link key={channel.id} href={`/channel/${channel.id}`}><Avatar accountId={channel.id} name={channel.display_name} src={channel.avatar_url} size={56}/><span>{channel.display_name}</span></Link>)}</div>}
    {error && !page ? <Problem text={error} onRetry={retry}/> : !page ? <CardSkeletons/>
      : !page.videos.length ? <Empty icon={<UsersRound size={28}/>} title={page.channels?.length ? 'No videos yet' : 'No subscriptions yet'} text={page.channels?.length ? 'New videos from your channels appear here.' : 'Subscribe to a channel to follow its new videos here.'}><Link href="/" className="secondary-button">Browse videos</Link></Empty>
      : <div className="video-grid">{page.videos.map((video, i) => <VideoCard key={video.id} video={video} index={i}/>)}</div>}
    {loadingMore && <CardSkeletons count={4}/>}
    {page?.next && !loadingMore && !error && <ReachEnd key={page.next} onReach={() => void more()}/>}
  </div>;
}

export default function Page() { return <Personal title="Subscriptions" why="Sign in to follow new videos from the channels you like."><Subscriptions/></Personal>; }
