'use client';

import { useEffect, useRef, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { api, reason, send } from '@/lib/client';
import { compact } from '@/lib/format';
import { useShell } from './shell-context';

export function LikeButton({ videoId }: { videoId: string }) {
  const { profile, signedIn, toast } = useShell();
  const [state, setState] = useState<{ liked: boolean; count: number } | null>(null);
  const [pop, setPop] = useState(0);
  const want = useRef(false);
  const sending = useRef(false);

  useEffect(() => {
    let active = true;
    api(`/api/videos/${videoId}/likes`).then(data => { if (active && !sending.current) { want.current = data.liked; setState({ liked: data.liked, count: data.count }); } }).catch(() => {});
    return () => { active = false; };
  }, [videoId, profile?.id]);

  async function toggle() {
    if (!signedIn('Sign in to like this video.')) return;
    const before = state || { liked: false, count: 0 };
    want.current = !before.liked;
    setState({ liked: want.current, count: Math.max(0, before.count + (want.current ? 1 : -1)) });
    if (want.current) setPop(value => value + 1);
    if (sending.current) return;
    // Quick taps settle on the last choice.
    sending.current = true;
    let saved = before.liked;
    try {
      while (saved !== want.current) {
        const next = want.current;
        const result = await send(`/api/videos/${videoId}/likes`, next ? 'POST' : 'DELETE');
        saved = next;
        if (saved === want.current && typeof result.count === 'number') setState({ liked: saved, count: result.count });
      }
    } catch (cause) { want.current = saved; setState({ liked: saved, count: Math.max(0, before.count + Number(saved) - Number(before.liked)) }); toast(reason(cause, 'Your like was not saved. Try again.')); }
    finally { sending.current = false; }
  }

  const liked = !!state?.liked;
  const total = state?.count || 0;
  return <button type="button" className={`pill like-button ${liked ? 'selected' : ''}`} onClick={() => void toggle()} aria-pressed={liked} aria-label={`Like, ${total} like${total === 1 ? '' : 's'}`}>
    <span className={pop && liked ? 'pop' : ''} key={`icon${pop}`}><ThumbsUp size={19} fill={liked ? 'currentColor' : 'none'}/></span>
    <span className="roll" key={`count${total}`}>{total ? compact(total) : 'Like'}</span>
  </button>;
}
