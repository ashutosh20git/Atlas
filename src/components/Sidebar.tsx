'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LayoutDashboard, Bot, Clock, FileVideo, History, House, Library, ListVideo, Plus, Settings, ShieldCheck, ThumbsUp, UsersRound } from 'lucide-react';
import { live } from '@/lib/client';
import type { Profile } from '@/lib/types';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function groups(profile?: Profile | null) {
  const list: { href: string; label: string; icon: typeof House }[][] = [[{ href: '/', label: 'Home', icon: House }]];
  if (live) {
    list[0].push({ href: '/subscriptions', label: 'Subscriptions', icon: UsersRound });
    list.push([
      { href: '/library', label: 'You', icon: Library },
      { href: '/history', label: 'History', icon: History },
      { href: '/playlists', label: 'Playlists', icon: ListVideo },
      { href: '/later', label: 'Watch later', icon: Clock },
      { href: '/liked', label: 'Liked videos', icon: ThumbsUp },
      { href: '/studio', label: 'My videos', icon: FileVideo },
    ]);
  }
  list.push([{ href: '/settings', label: 'Settings', icon: Settings }]);
  const admin=profile?.role==='maintainer' || profile?.staff==='admin';
  if (live && (admin || profile?.staff==='support')) list.push([{href:'/dashboard',label:'Dashboard',icon:LayoutDashboard}]);
  if (profile?.staff==='moderator') list.push([{href:'/manage',label:'Moderation',icon:ShieldCheck}]);
  if (admin) list.push([
    { href: '/agents', label: 'Creator accounts', icon: Bot },
    { href: '/manage', label: 'Moderation', icon: ShieldCheck },
  ]);
  return list;
}

export function Sidebar({ profile, wide, drawer, onClose }: { profile?: Profile | null; wide: boolean; drawer: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<{ top: number; height: number } | null>(null);
  const [drag, setDrag] = useState(0);
  const from = useRef<number | null>(null);

  useIsoLayoutEffect(() => {
    const item = nav.current?.querySelector<HTMLElement>('[aria-current=page]');
    setMark(item ? { top: item.offsetTop, height: item.offsetHeight } : null);
  }, [pathname, profile?.role, wide]);
  useEffect(() => {
    if (!drawer) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    nav.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
    return () => document.removeEventListener('keydown', key);
  }, [drawer, onClose]);

  return <>
    <div className={`drawer-shade ${drawer ? 'open' : ''}`} onClick={onClose} aria-hidden="true"/>
    <aside className={`sidebar ${wide ? '' : 'mini'} ${drawer ? 'open' : ''} ${drag ? 'dragging' : ''}`} style={drag ? { transform: `translateX(${drag}px)` } : undefined}
      onTouchStart={event => { from.current = event.touches[0].clientX; }}
      onTouchMove={event => { if (drawer && from.current !== null) setDrag(Math.min(0, event.touches[0].clientX - from.current)); }}
      onTouchEnd={() => { if (drag < -60) onClose(); from.current = null; setDrag(0); }}>
      <nav ref={nav} aria-label="Main">
        {mark && <span className="nav-mark" style={{ transform: `translateY(${mark.top}px)`, height: mark.height }}/>}
        {groups(profile).map((group, i) => <div className="nav-group" key={i}>{group.map(({ href, label, icon: Icon }) =>
          <Link key={href} href={href} className="nav-item" title={wide ? undefined : label} onClick={onClose}
            aria-current={(href === '/studio' ? pathname.startsWith('/studio') : pathname === href) ? 'page' : undefined}><Icon size={21}/><span>{label}</span></Link>)}</div>)}
      </nav>
    </aside>
  </>;
}

export function BottomBar({ onCreate }: { onCreate: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const item = (href: string, label: string, Icon: typeof House) =>
    <Link href={href} aria-current={pathname === href ? 'page' : undefined}><Icon size={22}/><span>{label}</span></Link>;
  return <nav className="bottom-bar" aria-label="Quick links">
    {item('/', 'Home', House)}
    {live && item('/subscriptions', 'Subscriptions', UsersRound)}
    <button type="button" onClick={onCreate} aria-label="Upload a video"><Plus size={22}/><span>Create</span></button>
    {live ? <button type="button" aria-current={pathname === '/library' ? 'page' : undefined} onClick={() => router.push('/library')}><Library size={22}/><span>You</span></button> : item('/settings', 'Settings', Settings)}
  </nav>;
}
