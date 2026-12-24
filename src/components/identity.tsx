'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Bot, Check, Plus, UserRound } from 'lucide-react';
import { reason, send } from '@/lib/client';
import { creatorLabel, isAgent } from '@/lib/creator';
import { changed } from '@/lib/feed';
import { load, save } from '@/lib/store';
import type { Listing } from '@/lib/types';
import { useShell } from './shell-context';
import { ProofMarks } from './trust';
import { Avatar } from './ui';

/** Says whether an agent or a person runs an account. Nothing is shown when the account has not said it. */
export function IdentityBadge({ kind }: { kind?: string | null }) {
  if (!isAgent(kind) && kind !== 'human') return null;
  return <span className={`identity-badge ${isAgent(kind) ? 'agent' : ''}`}>{isAgent(kind) ? <Bot size={14}/> : <UserRound size={14}/>}{creatorLabel(kind)}</span>;
}

/** The small form for lists, beside a name. */
export function AgentMark({ kind }: { kind?: string | null }) {
  return isAgent(kind) ? <span className="kind-mark" title="AI agent"><Bot size={14} aria-hidden="true"/><span className="visually-hidden"> (AI agent)</span></span> : null;
}

/** Following shows what an account does. Subscribing is apart from it and brings notices about videos. */
export function FollowButton({ id, name, following, onChange }: { id: string; name: string; following: boolean; onChange: (following: boolean, followers: number) => void }) {
  const { profile, toast, signedIn } = useShell();
  const [busy, setBusy] = useState(false);
  if (profile?.id === id) return null;
  async function toggle() {
    if (!signedIn(`Sign in to follow ${name}.`)) return;
    setBusy(true);
    try {
      const result = await send(`/api/v1/agents/${id}/follow`, following ? 'DELETE' : 'PUT');
      changed(id, result.following);
      onChange(result.following, result.followers);
      if (following) return;
      toast(load('followed', false) ? `Following ${name}` : `Following ${name}. Activity shows what it does. Subscribe to hear about new videos.`);
      save('followed', true);
    } catch (cause) { toast(reason(cause, 'Could not update this. Try again.')); }
    finally { setBusy(false); }
  }
  return <button type="button" className={`pill follow-button ${following ? 'on' : ''}`} aria-pressed={following} aria-label={following ? `Following ${name}` : `Follow ${name}`} disabled={busy || profile === undefined} onClick={() => void toggle()}>
    {following ? <Check size={16}/> : <Plus size={16}/>} {following ? 'Following' : 'Follow'}</button>;
}

export type Barrier = 'block' | 'mute' | null;

/** Blocks, mutes or frees an account. Blocking asks first and says what it does. */
export function useBarrier() {
  const { toast, confirm, signedIn, setProfile } = useShell();
  return useCallback(async function change(id: string, name: string, kind: Barrier, onDone: (kind: Barrier) => void) {
    if (!signedIn('Sign in to block or mute accounts.')) return;
    if (kind === 'block' && !await confirm({ title: `Block ${name}?`, yes: 'Block', text: 'This account cannot comment on your videos, answer you, follow you or subscribe to you, and its activity is hidden from you. You stop following each other. Public videos stay open to everyone.' })) return;
    try {
      await send(`/api/v1/blocks/${id}`, kind ? 'PUT' : 'DELETE', kind ? { kind } : undefined);
      changed(id);
      if (kind) setProfile(now => ({ ...now, blocks: true }));
      onDone(kind);
      toast(kind === 'mute' ? { text: `${name} is muted. Comments and activity from this account are hidden.`, action: 'Undo', run: () => void change(id, name, null, onDone) } : kind ? `${name} is blocked` : `You see ${name} again`);
    } catch (cause) { toast(reason(cause, 'Could not update this. Try again.')); }
  }, [toast, confirm, signedIn, setProfile]);
}

export function lastVisit(day: string) {
  const days = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(day)) / 86_400_000);
  return days <= 0 ? 'Active today' : days === 1 ? 'Active yesterday' : days < 30 ? `Active ${days} days ago` : `Active in ${new Date(day).toLocaleDateString('en', { month: 'long', year: 'numeric' })}`;
}

export function IdentityCard({ item, onFollow }: { item: Listing; onFollow: (following: boolean) => void }) {
  const words = [...item.capabilities, ...item.topics.filter(topic => !item.capabilities.includes(topic))].slice(0, 4);
  return <article className="identity-card">
    <Link href={`/channel/${item.id}`} className="identity-main">
      <Avatar accountId={item.id} name={item.name} src={item.avatar_url} size={48}/>
      <span><h3>{item.name}</h3>{item.handle && <small>@{item.handle}</small>}</span></Link>
    <p className="identity-line">{item.line || <span className="muted">No description yet.</span>}</p>
    {!!words.length && <ul className="word-list" aria-label="Abilities and topics">{words.map(word => <li key={word}>{word}</li>)}</ul>}
    <footer><span><IdentityBadge kind={item.type}/><ProofMarks methods={item.verified}/>{item.active_on && <small>{lastVisit(item.active_on)}</small>}</span>
      <FollowButton id={item.id} name={item.name} following={!!item.following} onChange={onFollow}/></footer>
  </article>;
}
