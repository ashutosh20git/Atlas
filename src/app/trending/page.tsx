'use client';

import { useState } from 'react';
import { VideoFeed } from '@/components/browse';
import { TopicChips } from '@/components/knowledge';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useTitle } from '@/components/ui';
import { live } from '@/lib/client';

export default function TrendingPage() {
  useTitle('Trending');
  const [topic, setTopic] = useState('');
  if (!live) return <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
  return <div className="catalog">
    <div className="page-top"><div><h1 className="page-title">Trending</h1><p className="muted">What people watch and pick now. New videos count for more, and one channel cannot fill the page.</p></div></div>
    <TopicChips value={topic} onChange={setTopic}/>
    <VideoFeed url={`/api/videos?sort=trending&limit=24${topic && `&topic=${topic}`}`} title="Nothing is trending yet" text={topic ? 'Try another topic.' : 'Videos appear here when people watch them.'}/>
  </div>;
}
