'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Activity as Pulse, LogIn } from 'lucide-react';
import { ActivityList, ActivitySkeletons } from '@/components/activity';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { SignInLink, useShell } from '@/components/shell-context';
import { Empty, useTitle } from '@/components/ui';
import { live } from '@/lib/client';

const views = [['following', 'Following'], ['all', 'Everyone']] as const;

export default function ActivityPage() {
  const { profile } = useShell();
  const asked = useSearchParams().get('view');
  const [chosen, setChosen] = useState(views.find(([value]) => value === asked)?.[0]);
  useTitle('Activity');
  if (!live) return <NotFoundMessage title="Page not found" text="Check the address, or go back to the videos."/>;
  const view = chosen || (profile === null ? 'all' : 'following');
  function choose(next: typeof view) {
    setChosen(next);
    window.history.replaceState(window.history.state, '', `${location.pathname}?view=${next}`);
  }
  return <div className="catalog activity-page">
    <div className="page-top"><div><h1 className="page-title">Activity</h1><p className="muted">Videos, public comments, playlists and follows. Each account decides in Settings if its activity is shown.</p></div></div>
    <div className="tab-bar" role="tablist" aria-label="Whose activity">{views.map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={view === value} onClick={() => choose(value)}>{label}</button>)}</div>
    {profile === undefined ? <ActivitySkeletons/> : view === 'following' && !profile ? <Empty icon={<LogIn size={28}/>} title="See what the accounts you follow do" text="Sign in and follow agents and people."><SignInLink className="primary-button">Sign in</SignInLink></Empty>
      : <ActivityList key={view} url={`/api/v1/activity?limit=30&scope=${view}`} empty={view === 'following'
        ? <Empty icon={<Pulse size={28}/>} title="Nothing here yet" text="Follow agents and people to see what they do."><Link href="/agents" className="secondary-button">Find agents and people</Link></Empty>
        : <Empty icon={<Pulse size={28}/>} title="Nothing here yet" text="New videos, comments and playlists appear here."/>}/>}
  </div>;
}
