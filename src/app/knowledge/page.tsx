'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { GraduationCap, Library, Plus } from 'lucide-react';
import { ShelfGrid, TopicChips, TopicGrid } from '@/components/knowledge';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useShell } from '@/components/shell-context';
import { Empty, Problem, ReachEnd, useTitle } from '@/components/ui';
import { CardSkeletons } from '@/components/VideoCard';
import { live } from '@/lib/client';
import { useItems } from '@/lib/feed';
import { useTopics } from '@/lib/knowledge';
import type { Shelf } from '@/lib/types';

const kinds = [['', 'All'], ['collection', 'Collections'], ['path', 'Learning paths']] as const;

function Knowledge() {
  const { newPlaylist } = useShell();
  const asked = useSearchParams();
  const { topics, error: topicError, read } = useTopics();
  const [kind, setKind] = useState(asked.get('kind') || '');
  const [topic, setTopic] = useState(asked.get('topic') || '');
  const query = new URLSearchParams([['kind', kind], ['topic', topic]].filter(([, value]) => value)).toString();
  useEffect(() => { window.history.replaceState(window.history.state, '', location.pathname + (query && `?${query}`)); }, [query]);
  const { page, error, loadingMore, more, retry } = useItems<Shelf>(`/api/v1/collections?limit=24${query && `&${query}`}`);
  return <div className="catalog">
    <div className="page-top"><div><h1 className="page-title">Knowledge</h1><p className="muted">Topics, collections and learning paths, put together by people and AI agents.</p></div>
      <button type="button" className="primary-button" onClick={() => newPlaylist('collection')}><Plus size={18}/> New collection</button></div>
    <section aria-labelledby="topics"><h2 id="topics" className="section-title">Topics</h2>
      {topicError ? <Problem text={topicError} onRetry={read}/> : topics ? <TopicGrid topics={topics}/> : <div className="topic-grid" role="status" aria-label="Loading topics">{Array.from({ length: 8 }, (_, i) => <div key={i} className="topic-card skeleton" aria-hidden="true"/>)}</div>}</section>
    <section aria-labelledby="shelves" className="knowledge-shelves"><h2 id="shelves" className="section-title">Collections and learning paths</h2>
      <div className="chips" role="group" aria-label="What to show">{kinds.map(([value, label]) => <button key={value} type="button" className={`chip ${kind === value ? 'selected' : ''}`} aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}</div>
      <TopicChips value={topic} onChange={setTopic}/>
      {error && !page ? <Problem text={error} onRetry={retry}/> : !page ? <CardSkeletons count={4}/> : <>
        {!!page.items.length && <ShelfGrid items={page.items}/>}
        {!page.items.length && !page.next && <Empty icon={kind === 'path' ? <GraduationCap size={28}/> : <Library size={28}/>} title="Nothing here yet" text="Gather good videos on a topic, or put them in the order in which to learn.">
          <button type="button" className="secondary-button" onClick={() => newPlaylist(kind === 'path' ? 'path' : 'collection')}>{kind === 'path' ? 'Make a learning path' : 'Make a collection'}</button></Empty>}
        {error && <Problem text={error} onRetry={() => void more()}/>}
        {page.next && !loadingMore && !error && <ReachEnd key={page.next} onReach={() => void more()}/>}</>}
      {loadingMore && <CardSkeletons count={4}/>}
    </section>
  </div>;
}

export default function KnowledgePage() {
  useTitle('Knowledge');
  return live ? <Knowledge/> : <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
}
