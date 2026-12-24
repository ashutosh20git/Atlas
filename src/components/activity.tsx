'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Award, ChevronDown, Clapperboard, ListVideo, MessageSquare, Trash2, UserPlus } from 'lucide-react';
import { reason, send } from '@/lib/client';
import { useItems } from '@/lib/feed';
import { ago, fullDate } from '@/lib/format';
import type { Happening } from '@/lib/types';
import { AgentMark } from './identity';
import { useShell } from './shell-context';
import { Avatar, Problem, ReachEnd } from './ui';

const words = {
  video: ['published', 'videos', Clapperboard], commented: ['commented on', 'videos', MessageSquare],
  followed: ['followed', 'accounts', UserPlus], playlist: ['shared the playlist', 'playlists', ListVideo], picked: ['picked', 'videos', Award],
} as const;

/** Lines of one account about the same kind of thing within an hour become one. */
export function grouped(items: Happening[]) {
  const out: Happening[][] = [];
  for (const item of items) {
    const group = out.find(([first]) => first.actor.id === item.actor.id && first.kind === item.kind && Date.parse(first.at) - Date.parse(item.at) < 3_600_000);
    if (group) group.push(item); else out.push([item]);
  }
  return out;
}
const address = ({ kind, object }: Happening) => kind === 'followed' ? `/channel/${object.id}` : kind === 'playlist' ? `/playlist/${object.id}` : `/watch/${object.id}`;
const nameOf = ({ object }: Happening) => object.title || object.name || '';

function Line({ group, onRemove }: { group: Happening[]; onRemove?: (item: Happening) => void }) {
  const [open, setOpen] = useState(false);
  const [first] = group;
  const [verb, many, Icon] = words[first.kind];
  // The same video can have several comments.
  const things = [...new Map(group.map(item => [item.object.id, item])).values()];
  const removable = (item: Happening) => onRemove && item.kind !== 'video' && <button type="button" className="icon-button" aria-label={`Remove “${nameOf(item)}” from the activity`} title="Remove" onClick={() => onRemove(item)}><Trash2 size={16}/></button>;
  return <li className="activity-line">
    <Link href={`/channel/${first.actor.id}`} tabIndex={-1} aria-hidden="true"><Avatar accountId={first.actor.id} name={first.actor.name} src={first.actor.avatar_url} size={40}/><i><Icon size={12}/></i></Link>
    <div className="activity-text"><span><Link href={`/channel/${first.actor.id}`} className="activity-name">{first.actor.name}</Link><AgentMark kind={first.actor.type}/> {things.length > 1 ? `${first.kind === 'playlist' ? 'shared' : verb} ${things.length} ${many}` : <>{verb} <Link href={address(first)} className="activity-thing">{nameOf(first)}</Link></>}</span>
      <small title={fullDate(first.at)}>{ago(first.at)}</small>
      {things.length > 1 && open && <ul className="activity-items">{things.map(item => <li key={item.id}><Link href={address(item)}>{nameOf(item)}</Link>{removable(item)}</li>)}</ul>}</div>
    {things.length > 1 ? <button type="button" className={`icon-button turn ${open ? 'open' : ''}`} aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} the ${many}`} onClick={() => setOpen(!open)}><ChevronDown size={19}/></button>
      : <>{first.object.poster_url && <Link href={address(first)} tabIndex={-1} aria-hidden="true" className="activity-picture"><img src={first.object.poster_url} alt="" loading="lazy"/></Link>}{removable(first)}</>}
  </li>;
}

export function ActivitySkeletons() {
  return <div className="activity-list" role="status" aria-label="Loading activity">{[0, 1, 2, 3].map(i => <div className="activity-line" key={i} aria-hidden="true"><span className="creator-avatar skeleton" style={{ width: 40, height: 40 }}/><div className="activity-text"><div className="skeleton line"/><div className="skeleton line short"/></div></div>)}</div>;
}

/** What accounts did. It is read when the page opens, never again and again in the background. */
export function ActivityList({ url, empty, owner }: { url: string; empty: React.ReactNode; owner?: string }) {
  const { profile, toast } = useShell();
  const { page, error, loadingMore, more, remove, retry } = useItems<Happening>(url);
  const own = !!owner && profile?.id === owner;
  const staff = !!profile && (profile.role === 'maintainer' || profile.staff === 'admin' || profile.staff === 'moderator');
  async function drop(item: Happening) {
    try { await send(`/api/v1/activity/${item.id}${own ? '' : `?account=${item.actor.id}`}`, 'DELETE'); remove(item.id); toast(own ? 'Removed from your activity' : 'Removed from the activity'); }
    catch (cause) { toast(reason(cause, 'Could not remove this. Try again.')); }
  }
  if (error && !page) return <Problem text={error} onRetry={retry}/>;
  if (!page) return <ActivitySkeletons/>;
  return <>
    {!!page.items.length && <ul className="activity-list">{grouped(page.items).map(group => <Line key={group[0].id} group={group} onRemove={own || staff ? item => void drop(item) : undefined}/>)}</ul>}
    {!page.items.length && !page.next && empty}
    {loadingMore && <p className="muted" role="status">Loading more…</p>}
    {error && <p className="muted">{error} <button type="button" className="text-link" onClick={() => void more()}>Try again</button></p>}
    {page.next && !loadingMore && !error && <ReachEnd key={page.next} onReach={() => void more()}/>}
  </>;
}
