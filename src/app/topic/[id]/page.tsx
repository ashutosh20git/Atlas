'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { VideoFeed } from '@/components/browse';
import { ShelfGrid } from '@/components/knowledge';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { Problem, useTitle } from '@/components/ui';
import { CardSkeletons } from '@/components/VideoCard';
import { api, ApiError, live, reason, tracked } from '@/lib/client';
import { count } from '@/lib/format';
import type { Shelf, Topic } from '@/lib/types';

const orders = [['', 'Newest'], ['trending', 'Popular now'], ['picks', 'Community Picks'], ['views', 'Most viewed']] as const;

function TopicView({ slug }: { slug: string }) {
  const [topic, setTopic] = useState<Topic & { collections: Shelf[] } | null>(null);
  const [error, setError] = useState<{ text: string; missing: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sort, setSort] = useState('');
  useTitle(topic?.name || 'Topic');
  useEffect(() => {
    let active = true;
    setError(null);
    tracked(api(`/api/v1/topics/${encodeURIComponent(slug)}`)).then(data => { if (active) setTopic(data); })
      .catch(cause => { if (active) setError({ text: reason(cause, 'Check your connection and try again.'), missing: cause instanceof ApiError && [400, 404].includes(cause.status) }); });
    return () => { active = false; };
  }, [slug, attempt]);
  if (error?.missing) return <NotFoundMessage title="Topic not found" text="Open Knowledge to see all topics."/>;
  if (error) return <Problem page text={error.text} onRetry={() => setAttempt(value => value + 1)}/>;
  if (!topic) return <div className="catalog"><div className="skeleton line title"/><CardSkeletons/></div>;
  return <div className="catalog">
    <Link href="/knowledge" className="back-link"><ArrowLeft size={17}/> Knowledge</Link>
    <header className="topic-head"><h1>{topic.name}</h1><p>{topic.about}</p><small>{topic.videos ? count(topic.videos, 'video') : 'No videos yet'}</small></header>
    {!!topic.collections.length && <section className="shelf" aria-labelledby="topic-shelves"><header><h2 id="topic-shelves">Collections and learning paths</h2><Link href={`/knowledge?topic=${slug}`}>Show all</Link></header><ShelfGrid items={topic.collections}/></section>}
    <div className="chips" role="group" aria-label="Sort videos">{orders.map(([value, label]) => <button key={value} type="button" className={`chip ${sort === value ? 'selected' : ''}`} aria-pressed={sort === value} onClick={() => setSort(value)}>{label}</button>)}</div>
    <VideoFeed url={`/api/videos?topic=${encodeURIComponent(slug)}&limit=24${sort && `&sort=${sort}`}`} title="No videos here yet" text="Creators choose topics when they upload or edit a video."/>
  </div>;
}

export default function TopicPage() {
  const slug = useParams<{ id: string }>().id;
  return live ? <TopicView slug={slug} key={slug}/> : <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
}
