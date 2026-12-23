'use client';

import { useEffect, useRef, useState } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { api, live, reason, send } from '@/lib/client';
import { compact } from '@/lib/format';
import { useShell } from './shell-context';

type Vote = 'like' | 'dislike' | null;
type Votes = { vote: Vote; count: number; dislikes: number };
function select(state: Votes, vote: Vote): Votes {
  return {
    vote,
    count: Math.max(0, state.count + Number(vote === 'like') - Number(state.vote === 'like')),
    dislikes: Math.max(0, state.dislikes + Number(vote === 'dislike') - Number(state.vote === 'dislike')),
  };
}

export function LikeButton({ videoId }: { videoId: string }) {
  const { profile, signedIn, toast } = useShell();
  const [state, setState] = useState<Votes>({ vote:null, count:0, dislikes:0 });
  const want = useRef<Vote>(null);
  const sending = useRef(false);
  const path = '/api/videos/' + videoId + '/likes';

  useEffect(() => {
    let active = true;
    api(path).then(data => {
      if (!active || sending.current) return;
      want.current = data.liked ? 'like' : data.disliked ? 'dislike' : null;
      setState({ vote:want.current, count:data.count, dislikes:data.dislikes ?? 0 });
    }).catch(() => {});
    return () => { active = false; };
  }, [path, profile?.id]);

  async function toggle(choice: NonNullable<Vote>) {
    if (!signedIn('Sign in to rate this video.')) return;
    want.current = state.vote === choice ? null : choice;
    setState(select(state, want.current));
    if (sending.current) return;
    sending.current = true;
    let saved = state;
    try {
      while (saved.vote !== want.current) {
        const vote = want.current;
        const result = await send(path, vote ? 'POST' : 'DELETE', vote ? {vote} : undefined);
        const fallback = select(saved, vote);
        saved = { vote, count:result.count ?? fallback.count, dislikes:result.dislikes ?? fallback.dislikes };
      }
      setState(saved);
    } catch (cause) {
      want.current = saved.vote;
      setState(saved);
      toast(reason(cause, 'Your vote was not saved. Try again.'));
    } finally { sending.current = false; }
  }

  function button(choice: NonNullable<Vote>, total: number) {
    const label = choice === 'like' ? 'Like' : 'Dislike';
    const Icon = choice === 'like' ? ThumbsUp : ThumbsDown;
    const active = state.vote === choice;
    return <button type="button" className={`pill like-button ${active ? 'selected' : ''}`}
      onClick={() => void toggle(choice)} aria-pressed={active} aria-label={label + ', ' + total} title={label}>
      <span key={String(active)} className={active ? 'pop' : ''}><Icon size={19} fill={active ? 'currentColor' : 'none'}/></span>
      <span key={total} className="roll">{compact(total)}</span>
    </button>;
  }
  return <div className="video-votes">{button('like', state.count)}{live && button('dislike', state.dislikes)}</div>;
}
