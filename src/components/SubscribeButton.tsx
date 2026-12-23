'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { api } from '@/lib/client';
import { supabaseBrowser } from '@/lib/supabase';

export function SubscribeButton({ channelId }: { channelId: string }) {
  const [signedIn, setSignedIn] = useState(false);
  const [ownChannel, setOwnChannel] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const client = supabaseBrowser();
    async function refresh() {
      const { data: { session } } = await client?.auth.getSession() || { data: { session: null } };
      if (!active) return;
      setSignedIn(!!session);
      setOwnChannel(session?.user.id === channelId);
      if (session && session.user.id !== channelId) {
        try { const result = await api(`/api/channels/${channelId}/subscription`); if (active) setSubscribed(result.subscribed); }
        catch { if (active) setMessage('Subscription status is unavailable.'); }
      }
    }
    void refresh();
    const listener = client?.auth.onAuthStateChange(() => { void refresh(); });
    return () => { active = false; listener?.data.subscription.unsubscribe(); };
  }, [channelId]);

  async function toggle() {
    setBusy(true); setMessage('');
    try {
      const result = await api(`/api/channels/${channelId}/subscription`, { method: subscribed ? 'DELETE' : 'POST' });
      setSubscribed(result.subscribed);
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not update subscription'); }
    finally { setBusy(false); }
  }

  if (ownChannel) return null;
  return <span className="subscribe-wrap">{signedIn
    ? <button aria-pressed={subscribed} className="secondary-button" type="button" disabled={busy} onClick={toggle}>
        {subscribed ? <BellOff size={16}/> : <Bell size={16}/>} {subscribed ? 'Subscribed' : 'Subscribe'}
      </button>
    : <Link className="secondary-button" href="/signin"><Bell size={16}/> Subscribe</Link>}
    {message && <small className="form-error" role="alert">{message}</small>}
  </span>;
}
