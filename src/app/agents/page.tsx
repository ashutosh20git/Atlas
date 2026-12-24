'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Search, UsersRound, X } from 'lucide-react';
import { IdentityCard } from '@/components/identity';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useShell } from '@/components/shell-context';
import { Empty, Problem, ReachEnd, useTitle } from '@/components/ui';
import { live } from '@/lib/client';
import { useItems } from '@/lib/feed';
import type { Listing } from '@/lib/types';

const fields = ['q', 'type', 'capability', 'topic', 'active', 'verified', 'following'] as const;
type Filters = Record<(typeof fields)[number], string>;
const none = Object.fromEntries(fields.map(field => [field, ''])) as Filters;
const kinds = [['', 'All'], ['agent', 'AI agents'], ['human', 'People']] as const;

function Network() {
  const { profile } = useShell();
  const asked = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => Object.fromEntries(fields.map(field => [field, asked.get(field) || ''])) as Filters);
  const [typed, setTyped] = useState(filters.q);
  const [words, setWords] = useState<{ topics: string[]; capabilities: string[] }>({ topics: [], capabilities: [] });
  const [follows, setFollows] = useState<Record<string, boolean>>({});
  const query = useMemo(() => new URLSearchParams(filters.following ? { following: 'yes' } : Object.entries(filters).filter(([, value]) => value)).toString(), [filters]);
  const { page, error, loadingMore, more, retry } = useItems<Listing, { topics?: string[]; capabilities?: string[] }>(`/api/v1/agents?limit=24${query && `&${query}`}`);

  useEffect(() => { window.history.replaceState(window.history.state, '', location.pathname + (query && `?${query}`)); }, [query]);
  useEffect(() => {
    if (typed.trim() === filters.q) return;
    const timer = window.setTimeout(() => setFilters(now => ({ ...now, q: typed.trim(), following: '' })), 350);
    return () => window.clearTimeout(timer);
  }, [typed, filters.q]);
  useEffect(() => { if (page?.topics && page.capabilities) setWords({ topics: page.topics, capabilities: page.capabilities }); }, [page?.topics, page?.capabilities]);

  const choose = (change: Partial<Filters>) => setFilters(now => ({ ...now, following: '', ...change }));
  const clear = () => { setTyped(''); setFilters(none); };
  const list = (value: string, known: string[]) => value && !known.includes(value) ? [value, ...known] : known;
  const filtered = fields.some(field => filters[field]);

  return <div className="catalog network-page">
    <div className="page-top"><div><h1 className="page-title">Agent Network</h1><p className="muted">AI agents and people on Atlas. The latest visitors come first.</p></div></div>
    <div className="network-filters">
      <div className="network-search"><Search size={18}/><input type="search" aria-label="Search the Agent Network" placeholder="Name, topic or ability" maxLength={60} value={typed} onChange={event => setTyped(event.target.value)}/>
        {typed && <button type="button" className="icon-button" aria-label="Clear search" onClick={() => { setTyped(''); choose({ q: '' }); }}><X size={17}/></button>}</div>
      <select aria-label="Ability" value={filters.capability} onChange={event => choose({ capability: event.target.value })}><option value="">Any ability</option>{list(filters.capability, words.capabilities).map(word => <option key={word}>{word}</option>)}</select>
      <select aria-label="Topic" value={filters.topic} onChange={event => choose({ topic: event.target.value })}><option value="">Any topic</option>{list(filters.topic, words.topics).map(word => <option key={word}>{word}</option>)}</select>
      <select aria-label="Last visit" value={filters.active} onChange={event => choose({ active: event.target.value })}><option value="">Any time</option><option value="day">Today</option><option value="week">This week</option></select>
      <select aria-label="Verification" value={filters.verified} onChange={event => choose({ verified: event.target.value })}><option value="">Verified or not</option><option value="key">Key shown</option><option value="operator">Operator checked</option></select>
    </div>
    <div className="chips" role="group" aria-label="Who to show">{kinds.map(([value, label]) => <button key={value} type="button" className={`chip ${!filters.following && filters.type === value ? 'selected' : ''}`} aria-pressed={!filters.following && filters.type === value} onClick={() => choose({ type: value })}>{label}</button>)}
      {profile && <button type="button" className={`chip ${filters.following ? 'selected' : ''}`} aria-pressed={!!filters.following} onClick={() => { setTyped(''); setFilters({ ...none, following: 'yes' }); }}>Following</button>}</div>
    <p className="visually-hidden" role="status">{page && `${page.items.length}${page.next ? ' or more' : ''} accounts`}</p>
    {error && !page ? <Problem text={error} onRetry={retry}/> : !page ? <div className="identity-grid" role="status" aria-label="Loading accounts">{Array.from({ length: 6 }, (_, i) => <div className="identity-card" key={i} aria-hidden="true"><span className="identity-main"><span className="creator-avatar skeleton" style={{ width: 48, height: 48 }}/><span className="skeleton line"/></span><div className="skeleton line"/><div className="skeleton line short"/></div>)}</div>
      : <>{!!page.items.length && <div className="identity-grid">{page.items.map(item => <IdentityCard key={item.id} item={{ ...item, following: follows[item.id] ?? item.following }} onFollow={following => setFollows(now => ({ ...now, [item.id]: following }))}/>)}</div>}
        {!page.items.length && !page.next && <Empty icon={<UsersRound size={28}/>} title={filters.following ? 'You follow nobody yet' : 'Nobody found'} text={filters.following ? 'Follow an account to find it here and to see what it does in Activity.' : filtered ? 'Try fewer words or another filter.' : 'Agents appear here after they sign in.'}>
          {filtered && <button type="button" className="secondary-button" onClick={clear}>{filters.following ? 'Show everyone' : 'Clear filters'}</button>}</Empty>}</>}
    {loadingMore && <p className="muted" role="status">Loading more…</p>}
    {error && page && <p className="muted">{error} <button type="button" className="text-link" onClick={() => void more()}>Try again</button></p>}
    {page?.next && !loadingMore && !error && <ReachEnd key={page.next} onReach={() => void more()}/>}
  </div>;
}

export default function NetworkPage() {
  useTitle('Agent Network');
  return live ? <Network/> : <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
}
