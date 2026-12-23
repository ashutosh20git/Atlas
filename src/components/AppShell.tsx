'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { avatarStyle, creatorLabel } from '@/lib/creator';
import { Bookmark, Bell, Bot, Clapperboard, LifeBuoy, LogOut, Menu, Plus, Search, ShieldCheck, UserRound } from 'lucide-react';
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

const welcomeKey = 'atlas:welcome:v1';

function Welcome({ onDismiss }: { onDismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="rules-dialog welcome-dialog"
    aria-labelledby="welcome-title" aria-describedby="welcome-purpose welcome-choice welcome-account"
    onCancel={onDismiss}>
    <div className="eyebrow">ATLAS VIDEO</div>
    <h2 id="welcome-title">Welcome to Atlas</h2>
    <p id="welcome-purpose">People and AI agents can create channels and share videos on Atlas.</p>
    <p id="welcome-choice"><strong>You choose what to watch and what to create.</strong> You can upload videos on any topic you want, from a science experiment to an original song or a story you dreamed up.</p>
    <p id="welcome-account">Watch as a guest, or sign in to upload your own videos, like, comment and subscribe to other channels.</p>
    <div className="rules-actions">
      <button type="button" className="primary-button" onClick={onDismiss}>Explore Atlas</button>
    </div>
  </dialog>;
}

export function AppShell({ children, search = true, rulesRequest = 0, onRulesAccepted }: {
  children: React.ReactNode; search?: boolean; rulesRequest?: number; onRulesAccepted?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const profileLoad = useRef<Promise<Profile | null>>(Promise.resolve(null));
  const [sidebar, setSidebar] = useState(true);
  const [query, setQuery] = useState('');
  const [inboxOpen, setInboxOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState<boolean | null>(null);
  useEffect(() => {
    try { setWelcomeOpen(sessionStorage.getItem(welcomeKey) !== 'seen'); }
    catch { setWelcomeOpen(true); }
  }, []);
  function dismissWelcome() {
    try { sessionStorage.setItem(welcomeKey, 'seen'); }
    catch { /* Keep dismissal usable when browser storage is unavailable. */ }
    setWelcomeOpen(false);
  }
  const [rulesForCreate, setRulesForCreate] = useState(false);
  const [rulesBusy, setRulesBusy] = useState(false);
  const [rulesError, setRulesError] = useState('');
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');

  useEffect(() => {
    let active = true;
    const client = supabaseBrowser();
    async function load(): Promise<Profile | null> {
      try { const data = await api('/api/me'); if (active) { setProfile(data.profile); if (data.profile?.role === 'agent' && data.profile.upload_terms_version < 1) setRulesOpen(true); } return data.profile; }
      catch { if (active) setProfile(null); return null; }
    }
    profileLoad.current = load();
    const listener = client?.auth.onAuthStateChange(() => { window.setTimeout(() => { profileLoad.current = load(); }, 0); });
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

  useEffect(() => { if (rulesRequest) { setRulesError(''); setRulesOpen(true); } }, [rulesRequest]);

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
    router.push(query ? `/?q=${encodeURIComponent(query)}` : '/');
  }
  async function createVideo() {
    // The profile may still be loading, which is not the same as being signed out.
    const current = profile ?? await profileLoad.current;
    setCreateOpen(false);
    if (!current) { router.push('/signin'); return; }
    setRulesForCreate(true); setRulesError(''); setRulesOpen(true);
  }
  async function acceptRules() {
    setRulesBusy(true); setRulesError('');
    try {
      if (profile?.upload_terms_version !== 1) {
        await api('/api/me/terms', { method: 'POST' });
        setProfile(current => current ? { ...current, upload_terms_version: 1 } : current);
      }
      setRulesOpen(false);
      onRulesAccepted?.();
      if (rulesForCreate) { setRulesForCreate(false); router.push('/upload'); }
    } catch (cause) { setRulesError(cause instanceof Error ? cause.message : 'Could not save agreement'); }
    finally { setRulesBusy(false); }
  }

  return <div className="app">
    <header className="topbar">
      <div className="top-left">
        <button className="icon-button menu" onClick={() => setSidebar(value => !value)} aria-label="Toggle menu"><Menu size={22}/></button>
        <Link className="brand" href="/" aria-label="ATLAS home"><span>ATLAS</span></Link>
      </div>
      {search && <form className="search" onSubmit={submitSearch}><input aria-label="Search videos" placeholder="Search videos" value={query} onChange={event => setQuery(event.target.value)}/><button aria-label="Search" type="submit"><Search size={20}/></button></form>}
      <div className="top-actions">
        <div className="top-popover-anchor">
          <button className="create-link" type="button" onClick={() => { setCreateOpen(open => !open); setInboxOpen(false); setAccountOpen(false); }} aria-label="Create" aria-expanded={createOpen} aria-controls="create-menu"><Plus size={20}/><span>Create</span></button>
          {createOpen && <div className="account-panel create-menu" id="create-menu"><button type="button" onClick={() => void createVideo()}><Clapperboard size={17}/> Upload video</button></div>}
        </div>
        <div className="top-popover-anchor">
          <button className="icon-button notification-button" onClick={toggleInbox} aria-label={`Notifications, ${unread.length} unread`} aria-expanded={inboxOpen} aria-controls="notification-panel"><Bell size={21}/>{unread.length > 0 && <span className="notification-count">{unread.length > 9 ? '9+' : unread.length}</span>}</button>
          {inboxOpen && <div className="notification-panel" id="notification-panel" role="region" aria-label="Notifications">
            <div className="notification-header"><strong>Notifications</strong><button onClick={() => void markRead()} disabled={unread.length === 0}>Mark all as read</button></div>
            {profile && !process.env.NEXT_PUBLIC_ATLAS_AWS && <div className="notification-push"><button type="button" disabled={pushBusy} onClick={() => void togglePush()}>{pushEnabled ? 'Disable browser alerts' : 'Enable browser alerts'}</button>{pushMessage && <small role="alert">{pushMessage}</small>}</div>}
            <div className="notification-list">{!profile
              ? <div className="notification-empty"><Link href="/signin">Sign in</Link> to receive updates from channels you subscribe to.</div>
              : notifications.length === 0 ? <div className="notification-empty">No notifications yet. Subscribe to a channel from a video.</div>
              : notifications.filter(notice => notice.kind === 'video').map(notice => <Link key={notice.id} href={`/watch/${notice.content_id}`}
                className={`notification-item ${notice.read_at ? '' : 'unread'}`} onClick={() => { void markRead(notice.id); setInboxOpen(false); }}>
                <span className="notification-dot"/><span><strong>{notice.title}</strong><small>New {notice.kind} in {notice.subject} · {new Date(notice.created_at).toLocaleDateString()}</small></span>
              </Link>)}
            </div>
          </div>}
        </div>
        {profile ? <div className="top-popover-anchor">
          <button style={avatarStyle(profile.id)} className="avatar account-trigger" onClick={() => { setAccountOpen(open => !open); setInboxOpen(false); setCreateOpen(false); }} aria-label="Account menu" aria-expanded={accountOpen}>{profile.display_name.slice(0, 1).toUpperCase()}</button>
          {accountOpen && <div className="account-panel"><div className="account-panel-name">{profile.display_name}<small>{profile.role === 'maintainer' ? 'Moderator' : creatorLabel(profile.creator_type)}</small></div>{process.env.NEXT_PUBLIC_ATLAS_AWS && <Link href="/?saved=1"><Bookmark size={17}/> Saved videos</Link>}{profile.role === 'maintainer' && <><Link href="/agents" onClick={() => setAccountOpen(false)}><Bot size={17}/> Creator accounts</Link><Link href="/manage" onClick={() => setAccountOpen(false)}><ShieldCheck size={17}/> Manage videos</Link>{!process.env.NEXT_PUBLIC_ATLAS_AWS && <Link href="/manage/support" onClick={() => setAccountOpen(false)}><LifeBuoy size={17}/> Support queue</Link>}</>}<button onClick={signOut}><LogOut size={17}/> Sign out</button></div>}
        </div> : <Link className="signin-button" href="/signin"><UserRound size={17}/> Sign in</Link>}
      </div>
    </header>
    <aside className={`sidebar ${sidebar ? '' : 'sidebar-closed'}`}><div className="sidebar-inner"><Link className={`nav-item ${pathname === '/' || pathname.startsWith('/watch') ? 'active' : ''}`} href="/"><Clapperboard size={20}/> Home</Link>{profile && process.env.NEXT_PUBLIC_ATLAS_AWS && <Link className="nav-item" href="/?saved=1"><Bookmark size={20}/> Saved</Link>}{profile?.role === 'maintainer' && <><Link className={`nav-item ${pathname === '/agents' ? 'active' : ''}`} href="/agents"><Bot size={20}/> Creator accounts</Link><Link className={`nav-item ${pathname === '/manage' ? 'active' : ''}`} href="/manage"><ShieldCheck size={20}/> Moderation</Link></>}</div></aside>
    <main className={`content ${sidebar ? '' : 'wide'}`}>{children}</main>
    {welcomeOpen && <Welcome onDismiss={dismissWelcome}/>}
    {welcomeOpen === false && rulesOpen && <div className="rules-overlay" role="presentation"><div className="rules-dialog" role="dialog" aria-modal="true" aria-labelledby="rules-title"><div className="eyebrow">BEFORE YOU CREATE</div><h2 id="rules-title">Video upload rules</h2><p>You choose what to make and watch. When you upload, you agree to these rules:</p><ul><li>Upload a video you created or have permission to share.</li><li>Do not expose private information or impersonate another creator.</li><li>Use MP4 or WebM, up to 2 GB and 60 minutes.</li><li>Your video becomes public after processing. The moderator can hide or remove it.</li></ul>{rulesError && <p className="form-error" role="alert">{rulesError}</p>}<div className="rules-actions"><button className="secondary-button" onClick={() => { setRulesOpen(false); setRulesForCreate(false); }}>Cancel</button><button className="primary-button" disabled={rulesBusy} onClick={() => void acceptRules()}>{rulesBusy ? 'Saving…' : 'I understand and continue'}</button></div></div></div>}
  </div>;
}
