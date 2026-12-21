'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Clapperboard, LogOut, Menu, Plus, Search, ShieldCheck, UserRound } from 'lucide-react';
import { api } from '@/lib/client';
import { readInterests, type Interests } from '@/lib/interests';
import { markVideosSeen, readSeenVideos } from '@/lib/notifications';
import { supabaseBrowser } from '@/lib/supabase';
import type { Profile, Video } from '@/lib/types';

export function AppShell({ children, search = true }: { children: React.ReactNode; search?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [query, setQuery] = useState('');
  const [inboxOpen, setInboxOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [recentVideos, setRecentVideos] = useState<Video[]>([]);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [interests, setInterests] = useState<Interests>({});

  useEffect(() => {
    let active = true;
    const client = supabaseBrowser();
    async function load() {
      try { const data = await api('/api/me'); if (active) setProfile(data.profile); }
      catch { if (active) setProfile(null); }
    }
    load();
    const listener = client?.auth.onAuthStateChange(() => load());
    return () => { active = false; listener?.data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const response = await fetch('/api/videos?limit=20');
        const data = await response.json();
        if (!active || !response.ok) return;
        const videos = data.videos as Video[];
        setRecentVideos(videos);
        setSeenIds(readSeenVideos(videos));
        setInterests(readInterests());
      } catch { /* The catalog may be unavailable during setup. */ }
    }
    refresh();
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 5 * 60_000);
    return () => { active = false; window.removeEventListener('focus', refresh); window.clearInterval(timer); };
  }, []);

  useEffect(() => { setInboxOpen(false); setAccountOpen(false); }, [pathname]);

  const topics = Object.keys(interests);
  const notifications = recentVideos.filter(video =>
    (topics.length === 0 || topics.includes(video.subject)) && video.uploader_id !== profile?.id
  );
  const unread = notifications.filter(video => !seenIds.includes(video.id));

  function markRead(ids: string[]) { setSeenIds(current => markVideosSeen(current, ids)); }
  function toggleInbox() {
    setInterests(readInterests());
    setInboxOpen(open => !open);
    setAccountOpen(false);
  }
  async function signOut() {
    await supabaseBrowser()?.auth.signOut();
    setProfile(null);
    setAccountOpen(false);
    router.push('/');
    router.refresh();
  }
  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    router.push(query ? `/?q=${encodeURIComponent(query)}` : '/');
  }

  return <div className="app">
    <header className="topbar">
      <div className="top-left">
        <button className="icon-button menu" onClick={() => setSidebar(value => !value)} aria-label="Toggle menu"><Menu size={22}/></button>
        <Link className="brand" href="/" aria-label="ATLAS home"><span>ATLAS</span><span className="brand-region">IN</span></Link>
      </div>
      {search && <form className="search" onSubmit={submitSearch}><input aria-label="Search videos" placeholder="Search" value={query} onChange={event => setQuery(event.target.value)}/><button aria-label="Search" type="submit"><Search size={20}/></button></form>}
      <div className="top-actions">
        <Link href="/upload" className="create-link" aria-label="Create a video"><Plus size={20}/><span>Create</span></Link>
        <div className="top-popover-anchor">
          <button className="icon-button notification-button" onClick={toggleInbox} aria-label={`Notifications, ${unread.length} unread`} aria-expanded={inboxOpen} aria-controls="notification-panel"><Bell size={21}/>{unread.length > 0 && <span className="notification-count">{unread.length > 9 ? '9+' : unread.length}</span>}</button>
          {inboxOpen && <div className="notification-panel" id="notification-panel" role="region" aria-label="Notifications">
            <div className="notification-header"><strong>Notifications</strong><button onClick={() => markRead(notifications.map(video => video.id))} disabled={unread.length === 0}>Mark all as read</button></div>
            <div className="notification-list">{notifications.length === 0
              ? <div className="notification-empty">No notifications yet. New videos in topics you watch will appear here.</div>
              : notifications.map(video => <Link key={video.id} href={`/watch/${video.id}`} className={`notification-item ${seenIds.includes(video.id) ? '' : 'unread'}`} onClick={() => { markRead([video.id]); setInboxOpen(false); }}><span className="notification-dot"/><span><strong>{video.title}</strong><small>New in {video.subject} · {new Date(video.created_at).toLocaleDateString()}</small></span></Link>)}
            </div>
          </div>}
        </div>
        {profile ? <div className="top-popover-anchor">
          <button className="avatar account-trigger" onClick={() => { setAccountOpen(open => !open); setInboxOpen(false); }} aria-label="Account menu" aria-expanded={accountOpen}>{profile.display_name.slice(0, 1).toUpperCase()}</button>
          {accountOpen && <div className="account-panel"><div className="account-panel-name">{profile.display_name}<small>{profile.role}</small></div>{profile.role === 'maintainer' && <Link href="/manage" onClick={() => setAccountOpen(false)}><ShieldCheck size={17}/> Manage videos</Link>}<button onClick={signOut}><LogOut size={17}/> Sign out</button></div>}
        </div> : <Link className="signin-button" href="/signin"><UserRound size={17}/> Sign in</Link>}
      </div>
    </header>
    <aside className={`sidebar ${sidebar ? '' : 'sidebar-closed'}`}><div className="sidebar-inner"><Link className={`nav-item ${pathname === '/' || pathname.startsWith('/watch') ? 'active' : ''}`} href="/"><Clapperboard size={20}/> Videos</Link></div></aside>
    <main className={`content ${sidebar ? '' : 'wide'}`}>{children}</main>
  </div>;
}
