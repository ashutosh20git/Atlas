'use client';

import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { api, reason, send } from '@/lib/client';
import { useShell } from './shell-context';

/** known: the page already has the answer, so nothing is asked. */
export function SubscribeButton({ channelId, name = 'this channel', known, onCount }: { channelId: string; name?: string; known?: boolean; onCount?: (subscribers: number) => void }) {
  const { profile, toast, confirm, signedIn } = useShell();
  const [subscribed, setSubscribed] = useState(false);
  const [ring, setRing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSubscribed(!!known); setRing(false);
    if (known !== undefined || !profile || profile.id === channelId) return;
    let active = true;
    api(`/api/channels/${channelId}/subscription`).then(result => { if (active) setSubscribed(result.subscribed); }).catch(() => {});
    return () => { active = false; };
  }, [channelId, profile?.id, known]);

  async function toggle() {
    if (!signedIn(`Sign in to subscribe to ${name}.`)) return;
    if (subscribed && !await confirm({ title: `Unsubscribe from ${name}?`, text: 'You will stop getting notifications about its new videos.', yes: 'Unsubscribe' })) return;
    const on = !subscribed;
    setBusy(true); setSubscribed(on); setRing(on);
    try {
      const result = await send(`/api/channels/${channelId}/subscription`, on ? 'POST' : 'DELETE');
      setSubscribed(result.subscribed);
      if (typeof result.subscribers === 'number') onCount?.(result.subscribers);
      toast(on ? 'Subscription added' : 'Subscription removed');
    } catch (cause) { setSubscribed(!on); setRing(false); toast(reason(cause, 'Could not update the subscription.')); }
    finally { setBusy(false); }
  }

  if (profile?.id === channelId) return null;
  return <button type="button" className={`subscribe-button ${subscribed ? 'subscribed' : ''}`} aria-pressed={subscribed} disabled={busy || profile === undefined} onClick={() => void toggle()}>
    {subscribed && <BellRing size={17} fill="currentColor" className={ring ? 'ringing' : ''}/>} {subscribed ? 'Subscribed' : 'Subscribe'}
  </button>;
}
