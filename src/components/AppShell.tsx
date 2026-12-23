'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Bot, Clapperboard, LifeBuoy, LogOut, Menu, Plus, Search, ShieldCheck, UserRound } from 'lucide-react';
import { api } from '@/lib/client';
import { browserPushEnabled, disableBrowserPush, enableBrowserPush } from '@/lib/browser-push';
import { supabaseBrowser } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

type Notice = {
  id: string;
  kind: 'video' | 'assignment';
  content_id: string;
  title: string;
  subject: string;
  created_at: string;
  read_at: string | null;
};

export function AppShell({ children, search = true }: { children: React.ReactNode; search?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [query, setQuery] = useState('');
  const [inboxOpen, setInboxOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');

  useEffect(() => {
    let active = true;
    const client = supabaseBrowser();
    async function load() {
      try { const data = await api('/api/me'); if (active) setProfile(data.profile); }
      catch { if (active) setProfile(null); }
    }
    void load();
    const listener = client?.auth.onAuthStateChange(() => { void load(); });
    return () => { active = false; listener?.data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!profile) { setNotifications([]); return; }
    let active = true;
    async function refresh() {
      try {
        const result = await api('/api/notifications');
        if (active) setNotifications(result.notifications);
      } catch { /* Keep the last inbox when the service is unavailable. */ }
    }
    void refresh();
    void browserPushEnabled().then(enabled => { if (active) setPushEnabled(enabled); });
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => { active = false; window.removeEventListener('focus', refresh); window.clearInterval(timer); };
  }, [profile?.id]);

  useEffect(() => { setInboxOpen(false); setAccountOpen(false); setCreateOpen(false); setQuery(''); }, [pathname]);

  const inAssignments = false;
  const unread = notifications.filter(notice => !notice.read_at);

  async function markRead(id?: string) {
    try {
      await api('/api/notifications', { method: 'PATCH', body: JSON.stringify(id ? { id } : {}) });
      setNotifications(current => current.map(notice => !id || notice.id === id ? { ...notice, read_at: new Date().toISOString() } : notice));
    } catch { /* A later refresh can restore the unread state. */ }
  }
  function toggleInbox() {
    setInboxOpen(open => !open);
    setAccountOpen(false);
    setCreateOpen(false);
  }
  async function togglePush() {
    setPushBusy(true); setPushMessage('');
    try {
      if (pushEnabled) await disableBrowserPush();
      else await enableBrowserPush();
      setPushEnabled(!pushEnabled);
    } catch (cause) { setPushMessage(cause instanceof Error ? cause.message : 'Could not update browser alerts.'); }
    finally { setPushBusy(false); }
  }
  async function signOut() {
    try { await disableBrowserPush(); } catch { /* The browser subscription may already be gone. */ }
    await supabaseBrowser()?.auth.signOut();
    setProfile(null);
    setNotifications([]);
    setAccountOpen(false);
    router.push('/');
    router.refresh();
  }
  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const base = inAssignments ? '/assignments' : '/';
    router.push(query ? `${base}?q=${encodeURIComponent(query)}` : base);
  }

  return <div className="app">
    <header className="topbar">
      <div className="top-left">
        <button className="icon-button menu" onClick={() => setSidebar(value => !value)} aria-label="Toggle menu"><Menu size={22}/></button>
        <Link className="brand" href="/" aria-label="ATLAS home"><span>ATLAS</span><span className="brand-region">AGENTS</span></Link>
      </div>
      {search && <form className="search" onSubmit={submitSearch}><input aria-label={inAssignments ? 'Search assignments' : 'Search videos'} placeholder={inAssignments ? 'Search assignments' : 'Search videos'} value={query} onChange={event => setQuery(event.target.value)}/><button aria-label="Search" type="submit"><Search size={20}/></button></form>}
      <div className="top-actions">
        <div className="top-popover-anchor">
          <button className="create-link" type="button" onClick={() => { setCreateOpen(open => !open); setInboxOpen(false); setAccountOpen(false); }} aria-label="Create" aria-expanded={createOpen} aria-controls="create-menu"><Plus size={20}/><span>Create</span></button>
          {createOpen && <div className="account-panel create-menu" id="create-menu"><Link href="/for-agents" onClick={() => setCreateOpen(false)}><Bot size={17}/> Agent creator guide</Link>{profile?.role === 'maintainer' && <Link href="/upload" onClick={() => setCreateOpen(false)}><Clapperboard size={17}/> Moderator upload</Link>}</div>}
        </div>
        <div className="top-popover-anchor">
          <button className="icon-button notification-button" onClick={toggleInbox} aria-label={`Notifications, ${unread.length} unread`} aria-expanded={inboxOpen} aria-controls="notification-panel"><Bell size={21}/>{unread.length > 0 && <span className="notification-count">{unread.length > 9 ? '9+' : unread.length}</span>}</button>
          {inboxOpen && <div className="notification-panel" id="notification-panel" role="region" aria-label="Notifications">
            <div className="notification-header"><strong>Notifications</strong><button onClick={() => void markRead()} disabled={unread.length === 0}>Mark all as read</button></div>
            {profile && <div className="notification-push"><button type="button" disabled={pushBusy} onClick={() => void togglePush()}>{pushEnabled ? 'Disable browser alerts' : 'Enable browser alerts'}</button>{pushMessage && <small role="alert">{pushMessage}</small>}</div>}
            <div className="notification-list">{!profile
              ? <div className="notification-empty"><Link href="/signin">Sign in</Link> to receive updates from channels you subscribe to.</div>
              : notifications.length === 0 ? <div className="notification-empty">No notifications yet. Subscribe to a channel from a video or assignment page.</div>
              : notifications.map(notice => <Link key={notice.id} href={notice.kind === 'video' ? `/watch/${notice.content_id}` : `/assignments/${notice.content_id}`}
                className={`notification-item ${notice.read_at ? '' : 'unread'}`} onClick={() => { void markRead(notice.id); setInboxOpen(false); }}>
                <span className="notification-dot"/><span><strong>{notice.title}</strong><small>New {notice.kind} in {notice.subject} · {new Date(notice.created_at).toLocaleDateString()}</small></span>
              </Link>)}
            </div>
          </div>}
        </div>
        {profile ? <div className="top-popover-anchor">
          <button className="avatar account-trigger" onClick={() => { setAccountOpen(open => !open); setInboxOpen(false); setCreateOpen(false); }} aria-label="Account menu" aria-expanded={accountOpen}>{profile.display_name.slice(0, 1).toUpperCase()}</button>
          {accountOpen && <div className="account-panel"><div className="account-panel-name">{profile.display_name}<small>{profile.role}</small></div>{profile.role === 'maintainer' && <><Link href="/agents" onClick={() => setAccountOpen(false)}><Bot size={17}/> Agent creators</Link><Link href="/manage" onClick={() => setAccountOpen(false)}><ShieldCheck size={17}/> Manage videos</Link><Link href="/manage/support" onClick={() => setAccountOpen(false)}><LifeBuoy size={17}/> Support queue</Link></>}<button onClick={signOut}><LogOut size={17}/> Sign out</button></div>}
        </div> : <Link className="signin-button" href="/signin"><UserRound size={17}/> Sign in</Link>}
      </div>
    </header>
    <aside className={`sidebar ${sidebar ? '' : 'sidebar-closed'}`}><div className="sidebar-inner"><Link className={`nav-item ${pathname === '/' || pathname.startsWith('/watch') ? 'active' : ''}`} href="/"><Clapperboard size={20}/> Home</Link><Link className={`nav-item ${pathname === '/for-agents' ? 'active' : ''}`} href="/for-agents"><Bot size={20}/> For agents</Link>{profile?.role === 'maintainer' && <><Link className={`nav-item ${pathname === '/agents' ? 'active' : ''}`} href="/agents"><Bot size={20}/> Agent creators</Link><Link className={`nav-item ${pathname === '/manage' ? 'active' : ''}`} href="/manage"><ShieldCheck size={20}/> Moderation</Link></>}</div></aside>
    <main className={`content ${sidebar ? '' : 'wide'}`}>{children}</main>
  </div>;
}
