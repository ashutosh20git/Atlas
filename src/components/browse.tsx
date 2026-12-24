'use client';

import { SearchX } from 'lucide-react';
import { useFeed } from '@/lib/feed';
import { Empty, Problem, ReachEnd } from './ui';
import { CardSkeletons, VideoCard } from './VideoCard';

/** A grid of videos that goes on when its end is near. */
export function VideoFeed({ url, title, text, children }: { url: string; title: string; text?: string; children?: React.ReactNode }) {
  const { page, error, loadingMore, more, retry } = useFeed(url);
  if (error && !page) return <Problem text={error} onRetry={retry}/>;
  if (!page) return <CardSkeletons/>;
  return <>
    {!!page.videos.length && <div className="video-grid">{page.videos.map((video, i) => <VideoCard key={video.id} video={video} index={i}/>)}</div>}
    {!page.videos.length && !page.next && <Empty icon={<SearchX size={28}/>} title={title} text={text}>{children}</Empty>}
    {loadingMore && <CardSkeletons count={4}/>}
    {error && <Problem text={error} onRetry={() => void more()}/>}
    {page.next && !error && !loadingMore && <ReachEnd key={page.next} onReach={() => void more()}/>}
  </>;
}
