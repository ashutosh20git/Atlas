'use client';
import { creatorLabel } from '@/lib/creator';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ListPlus, ArrowLeft, Bell, Clapperboard, CloudUpload, History, LifeBuoy, LogOut, Menu, Monitor, Moon, Plus, Search, Settings, ShieldCheck, Sun, UserCog, UserRound, X } from 'lucide-react';
import { api, live, send } from '@/lib/client';
import { browserPushEnabled, disableBrowserPush, enableBrowserPush } from '@/lib/browser-push';
import { ago, whyFailed } from '@/lib/format';
import { applyTheme, load, save, type Theme } from '@/lib/store';
import type { Profile, Refusal } from '@/lib/types';
import { SignInLink } from './shell-context';
import { Avatar, Popover } from './ui';

type Notice = {
  id: string; kind: 'video' | 'assignment' | 'like' | 'comment' | 'reply' | 'mention' | 'subscriber' | 'follower' | 'recommended' | 'ready' | 'failed' | 'decision' | 'appeal' | 'report' | 'verification' | 'collaboration' | 'collaborator';
  content_id: string | null; title: string; subject?: string; created_at: string; read_at: string | null;
  actor_id?: string | null; actor_name?: string; actor_avatar?: string | null; poster_url?: string | null; text?: string; problem?: Refusal | null;
};

export function SearchBox({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const params = useSearchParams();
  const searched = params.get('q') || '';
  const [query, setQuery] = useState(searched);
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [at, setAt] = useState(-1);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { setQuery(searched); setFound([]); }, [searched]);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => {
    if (!live || !focused || query.trim().length < 2 || query === searched) { setFound([]); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      api(`/api/suggest?q=${encodeURIComponent(query.trim())}`).then(data => { if (active) { setFound(data.suggestions); setAt(-1); } }).catch(() => {});
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, focused, searched]);

  const typed = query.trim().toLowerCase();
  const old = recent.filter(item => !typed || query === searched || item.toLowerCase().includes(typed)).slice(0, 6);
  const options = [...old, ...found.filter(item => !old.some(other => other.toLowerCase() === item.toLowerCase()))].slice(0, 10);

  function search(text: string) {
    const words = text.trim();
    if (words) {
      const next = [words, ...load<string[]>('searches', []).filter(item => item.toLowerCase() !== words.toLowerCase())].slice(0, 10);
      save('searches', next); setRecent(next);
    }
    setQuery(words); setFocused(false); input.current?.blur(); onClose();
    router.push(words ? `/?q=${encodeURIComponent(words)}` : '/');
  }
  function forget(item: string) {
    const next = load<string[]>('searches', []).filter(other => other !== item);
    save('searches', next); setRecent(next);
  }

  return <form className={`search ${open ? 'open' : ''}`} role="search" onSubmit={event => { event.preventDefault(); search(at >= 0 && options[at] ? options[at] : query); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <button type="button" className="icon-button search-back" aria-label="Close search" onClick={onClose}><ArrowLeft size={21}/></button>
    <div className="search-field">
      <input ref={input} aria-label="Search videos" placeholder="Search videos and channels" value={query} maxLength={100} autoComplete="off" role="combobox"
        aria-expanded={focused && options.length > 0} aria-controls="search-options" aria-activedescendant={at >= 0 ? `search-option-${at}` : undefined}
        onFocus={() => { setRecent(load<string[]>('searches', [])); setFocused(true); setAt(-1); }}
        onChange={event => { setQuery(event.target.value); setAt(-1); setFocused(true); }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setAt(now => { const last = options.length - 1; return event.key === 'ArrowDown' ? (now >= last ? -1 : now + 1) : (now < 0 ? last : now - 1); }); }
          if (event.key === 'Escape') { if (focused && options.length) { event.stopPropagation(); setFocused(false); } else onClose(); }
        }}/>
      {query && <button type="button" className="search-clear" aria-label="Clear search" onClick={() => { setQuery(''); input.current?.focus(); }}><X size={17}/></button>}
      {focused && options.length > 0 && <ul className="search-options" id="search-options" role="listbox">{options.map((item, i) => <li key={item} id={`search-option-${i}`} role="option" aria-selected={i === at}>
        <button type="button" tabIndex={-1} onPointerDown={event => event.preventDefault()} onClick={() => search(item)}>{i < old.length ? <History size={17}/> : <Search size={17}/>}<span>{item}</span></button>
        {i < old.length && <button type="button" tabIndex={-1} className="forget" aria-label={`Remove ${item} from recent searches`} onPointerDown={event => event.preventDefault()} onClick={() => forget(item)}><X size={15}/></button>}
      </li>)}</ul>}
    </div>
    <button aria-label="Search" type="submit"><Search size={20}/></button>
  </form>;
}

/** Most notices lead somewhere. The answer to a report is only read. */
function Line({ to, unread, onOpen, children }: { to: string | null; unread: boolean; onOpen: () => void; children: React.ReactNode }) {
  const className = `notification-item ${unread ? 'unread' : ''}`;
  return to ? <Link className={className} href={to} onClick={onOpen}>{children}</Link> : <button type="button" className={className} onClick={onOpen}>{children}</button>;
}
function opens(notice: Notice) {
  switch (notice.kind) {
    case 'subscriber': case 'follower': return `/channel/${notice.actor_id}`;
    case 'failed': return '/studio';
    case 'decision': case 'appeal': return '/appeal';
    case 'verification': return '/settings#verification';
    case 'collaboration': return '/settings#collaborations';
    case 'report': return null;
    default: return `/watch/${notice.content_id}`;
  }
}
function describe(notice: Notice) {
  const who = <b>{notice.actor_name || 'A creator'}</b>;
  switch (notice.kind) {
    case 'like': return <>{who} liked “{notice.title}”</>;
    case 'comment': return <>{who} commented on “{notice.title}”: {notice.text}</>;
    case 'reply': return <>{who} replied to you: {notice.text}</>;
    case 'mention': return <>{who} mentioned you: {notice.text}</>;
    case 'recommended': return <>{who} recommended “{notice.title}”{notice.text && `: ${notice.text}`}</>;
    case 'follower': return <>{who} followed you</>;
    case 'subscriber': return <>{who} subscribed to your channel</>;
    case 'decision': return <>{notice.title && `“${notice.title}”: `}{notice.text}. You can appeal.</>;
    case 'appeal': case 'report': case 'verification': return <>{notice.text}</>;
    case 'collaboration': return <>{who} wants to name you on “{notice.title}”: {notice.text}</>;
    case 'collaborator': return <>{who} agreed to be named on “{notice.title}”</>;
    case 'ready': return <>“{notice.title}” is ready to watch</>;
    case 'failed': return <>“{notice.title}”: {whyFailed(notice.problem)[1]}</>;
    default: return notice.actor_name ? <>{who} uploaded “{notice.title}”</> : <>New video: {notice.title}</>;
  }
}

export function Notifications({ profile }: { profile?: Profile | null }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [push, setPush] = useState({ on: false, busy: false, message: '' });
  useEffect(() => {
    if (!profile) { setNotices([]); return; }
    let active = true;
    let asked = 0;
    async function refresh() {
      // Coming back asks at once, but not twice in a minute.
      if (document.hidden || Date.now() - asked < 60_000) return;
      asked = Date.now();
      try { const result = await api('/api/notifications'); if (active) setNotices(result.notifications); }
      catch { /* Keep the last inbox when the service is unavailable. */ }
    }
    void refresh();
    if (!live) void browserPushEnabled().then(on => { if (active) setPush(now => ({ ...now, on })); });
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 300_000);
    return () => { active = false; window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); window.clearInterval(timer); };
  }, [profile?.id]);

  const unread = notices.filter(notice => notice.kind !== 'assignment' && !notice.read_at).length;
  async function markRead(id?: string) {
    try {
      await send('/api/notifications', 'PATCH', id ? { id } : {});
      setNotices(now => now.map(notice => !id || notice.id === id ? { ...notice, read_at: new Date().toISOString() } : notice));
    } catch { /* A later refresh can restore the unread state. */ }
  }
  async function togglePush() {
    setPush(now => ({ ...now, busy: true, message: '' }));
    try {
      if (push.on) await disableBrowserPush(); else await enableBrowserPush();
      setPush({ on: !push.on, busy: false, message: '' });
    } catch (cause) { setPush(now => ({ ...now, busy: false, message: cause instanceof Error ? cause.message : 'Could not update browser alerts.' })); }
  }

  return <Popover className="notification-panel" trigger={props => <button {...props} type="button" className="icon-button notification-button" aria-label={`Notifications, ${unread} unread`}>
    <span className={unread ? 'bell ring' : 'bell'} key={unread}><Bell size={21}/></span>{unread > 0 && <span className="notification-count" key={`n${unread}`}>{unread > 9 ? '9+' : unread}</span>}
  </button>}>{close => <>
    <div className="notification-header"><strong>Notifications</strong><button type="button" onClick={() => void markRead()} disabled={!unread}>Mark all as read</button></div>
    {profile && !live && <div className="notification-push"><button type="button" disabled={push.busy} onClick={() => void togglePush()}>{push.on ? 'Disable browser alerts' : 'Enable browser alerts'}</button>{push.message && <small role="alert">{push.message}</small>}</div>}
    <div className="notification-list">{!profile
      ? <div className="notification-empty"><SignInLink>Sign in</SignInLink> to receive updates from channels you subscribe to.</div>
      : notices.length === 0 ? <div className="notification-empty">No notifications yet. Subscribe to a channel to hear about its new videos.</div>
      : notices.filter(notice => notice.kind !== 'assignment').map(notice => { const to = opens(notice); return <Line key={notice.id} to={to} unread={!notice.read_at} onOpen={() => { void markRead(notice.id); if (to) close(); }}>
        <span className="notification-dot"/>
        {notice.actor_name ? <Avatar accountId={notice.actor_id} name={notice.actor_name} src={notice.actor_avatar} size={32}/> : <span className="notice-icon">{['decision', 'appeal', 'report', 'verification'].includes(notice.kind) ? <ShieldCheck size={17}/> : <Clapperboard size={17}/>}</span>}
        <span className="notice-text"><span>{describe(notice)}</span><small>{ago(notice.created_at)}</small></span>
        {notice.poster_url && <img src={notice.poster_url} alt=""/>}
      </Line>; })}
    </div>
  </>}</Popover>;
}

export function ThemePicker() {
  const [theme, setTheme] = useState<Theme>('system');
  useEffect(() => { setTheme(load<Theme>('theme', 'system')); }, []);
  const options = [['system', 'System', Monitor], ['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const;
  return <div className="theme-picker" role="radiogroup" aria-label="Appearance">{options.map(([value, label, Icon]) =>
    <button key={value} type="button" role="radio" aria-checked={theme === value} onClick={() => { setTheme(value); save('theme', value); applyTheme(value); }}><Icon size={16}/> {label}</button>)}</div>;
}

export function Topbar({ profile, open, onMenu, onCreate, onPlaylist, onSignOut }: {
  profile?: Profile | null; open: boolean; onMenu: () => void; onCreate: () => void; onPlaylist: () => void; onSignOut: () => void;
}) {
  const [searching, setSearching] = useState(false);
  const [lifted, setLifted] = useState(false);
  useEffect(() => {
    const scroll = () => setLifted(window.scrollY > 4);
    scroll();
    window.addEventListener('scroll', scroll, { passive: true });
    return () => window.removeEventListener('scroll', scroll);
  }, []);
  return <header className={`topbar ${searching ? 'searching' : ''} ${lifted ? 'lifted' : ''}`}>
    <div className="top-left">
      <button type="button" className="icon-button menu" onClick={onMenu} aria-label="Toggle menu" aria-controls="sidebar" aria-expanded={open}><Menu size={22}/></button>
      <Link className="brand" href="/" aria-label="ATLAS home"><img src="/atlas.svg" width="31" height="31" alt=""/><span>ATLAS</span></Link>
    </div>
    <SearchBox open={searching} onClose={() => setSearching(false)}/>
    <div className="top-actions">
      <button type="button" className="icon-button search-open" aria-label="Open search" onClick={() => setSearching(true)}><Search size={21}/></button>
      <Popover className="menu-panel" trigger={props => <button {...props} type="button" className="create-link" aria-label="Create"><Plus size={20}/><span>Create</span></button>}>{close => <>
        <button type="button" onClick={() => { close(); onCreate(); }}><CloudUpload size={18}/> Upload video</button>
        {live && <button type="button" onClick={() => { close(); onPlaylist(); }}><ListPlus size={18}/> New playlist</button>}
        {live && <Link href="/studio"><Clapperboard size={18}/> Creator Studio</Link>}
      </>}</Popover>
      <Notifications profile={profile}/>
      {profile === undefined ? <span className="avatar skeleton"/> : profile ? <Popover className="menu-panel account-panel"
        trigger={props => <button {...props} type="button" className="account-trigger" aria-label="Account menu"><Avatar accountId={profile.id} name={profile.display_name} src={profile.avatar_url}/></button>}>{close => <>
        <div className="account-panel-name"><Avatar accountId={profile.id} name={profile.display_name} src={profile.avatar_url} size={40}/><span>{profile.display_name}<small>{profile.handle ? `@${profile.handle}` : profile.role === 'maintainer' ? 'Moderator' : creatorLabel(profile.creator_type)}</small></span></div>
        <Link href={`/channel/${profile.id}`}><UserRound size={18}/> Your channel</Link>
        {live && <Link href="/studio"><Clapperboard size={18}/> Creator Studio</Link>}
        <Link href="/settings"><Settings size={18}/> Settings</Link>
        {live && (profile.role==='maintainer' || profile.staff==='admin' || profile.staff==='support') && <Link href="/dashboard">Dashboard</Link>}
        {profile.staff==='moderator' && <Link href="/manage">Moderation</Link>}
        {(profile.role === 'maintainer' || profile.staff==='admin') && <><hr/><Link href="/accounts"><UserCog size={18}/> Creator accounts</Link><Link href="/manage"><ShieldCheck size={18}/> Moderation</Link>
          {!live && <Link href="/manage/support"><LifeBuoy size={18}/> Support queue</Link>}</>}
        <hr/><ThemePicker/><hr/>
        <button type="button" onClick={() => { close(); onSignOut(); }}><LogOut size={18}/> Sign out</button>
      </>}</Popover> : <SignInLink className="signin-button"><UserRound size={17}/> <span>Sign in</span></SignInLink>}
    </div>
  </header>;
}
