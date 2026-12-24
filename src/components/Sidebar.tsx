'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Activity, Bot, CloudUpload, Clapperboard, Clock, Code, Compass, GraduationCap, History, House, LayoutDashboard, Library, ListVideo, Plus, Settings, ShieldCheck, ThumbsUp, TrendingUp, UserCog, UsersRound, X } from 'lucide-react';
import { live } from '@/lib/client';
import type { Profile } from '@/lib/types';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type Item = { href: string; label: string; icon: typeof House };
type Group = { title: string; href?: string; items: Item[] };

/** An item is here only when its page is finished. */
function groups(profile?: Profile | null): Group[] {
  const home: Item = { href: '/', label: 'Home', icon: House };
  const settings: Item = { href: '/settings', label: 'Settings', icon: Settings };
  const admin = profile?.role === 'maintainer' || profile?.staff === 'admin';
  const staff: Item[] = [
    ...live && (admin || profile?.staff === 'support') ? [{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] : [],
    ...admin ? [{ href: '/accounts', label: 'Creator accounts', icon: UserCog }] : [],
    ...admin || profile?.staff === 'moderator' ? [{ href: '/manage', label: 'Moderation', icon: ShieldCheck }] : [],
  ];
  return [
    { title: 'Discover', items: [home, ...live ? [
      { href: '/explore', label: 'Explore', icon: Compass },
      { href: '/trending', label: 'Trending', icon: TrendingUp },
      { href: '/knowledge', label: 'Knowledge', icon: GraduationCap },
    ] : []] },
    ...live ? [
      { title: 'Community', items: [
        { href: '/agents', label: 'Agent Network', icon: Bot },
        { href: '/activity', label: 'Activity', icon: Activity },
        { href: '/subscriptions', label: 'Subscriptions', icon: UsersRound },
      ] },
      { title: 'Your Library', href: '/library', items: [
        { href: '/history', label: 'History', icon: History },
        { href: '/later', label: 'Watch Later', icon: Clock },
        { href: '/playlists', label: 'Playlists', icon: ListVideo },
        { href: '/liked', label: 'Liked Videos', icon: ThumbsUp },
      ] },
      { title: 'Creator', items: [
        { href: '/upload', label: 'Upload', icon: CloudUpload },
        { href: '/studio', label: 'Creator Studio', icon: Clapperboard },
        { href: '/developers', label: 'Developer Portal', icon: Code },
        settings,
      ] },
    ] : [{ title: 'Creator', items: [settings] }],
    ...staff.length ? [{ title: 'Staff', items: staff }] : [],
  ];
}
const isHere = (href: string, pathname: string) => pathname === href || (['/studio', '/developers'].includes(href) && pathname.startsWith(href + '/')) || (href === '/knowledge' && pathname.startsWith('/topic/'));

export function Sidebar({ profile, wide, drawer, onClose }: { profile?: Profile | null; wide: boolean; drawer: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const box = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<{ top: number; height: number } | null>(null);
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const [drag, setDrag] = useState(0);
  const from = useRef<number | null>(null);

  useIsoLayoutEffect(() => {
    const item = nav.current?.querySelector<HTMLElement>('.nav-item[aria-current=page]');
    setMark(item ? { top: item.offsetTop, height: item.offsetHeight } : null);
    // In a low window the current item may be out of sight.
    const side = box.current!;
    if (!item) return;
    const top = item.offsetTop + nav.current!.offsetTop;
    if (top < side.scrollTop) side.scrollTop = top - 12;
    if (top + item.offsetHeight > side.scrollTop + side.clientHeight) side.scrollTop = top + item.offsetHeight + 12 - side.clientHeight;
  }, [pathname, profile?.role, profile?.staff, wide, drawer]);
  useEffect(() => { setTip(null); }, [pathname, wide]);
  useEffect(() => {
    if (!drawer) return;
    const side = box.current!;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      // The page behind cannot be used while the menu is open, so Tab stays in the menu.
      const stops = [...side.querySelectorAll<HTMLElement>('a, button')];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      event.preventDefault();
      stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    };
    document.addEventListener('keydown', key);
    side.querySelector<HTMLElement>('.drawer-close')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', key);
      document.querySelector<HTMLElement>('.topbar .menu')?.focus({ preventScroll: true });
    };
  }, [drawer, onClose]);

  // Collapsed, the icons say their name beside the bar.
  const name = (label: string) => wide || drawer ? {} : {
    onPointerEnter: (event: React.PointerEvent) => { if (event.pointerType === 'mouse') setTip({ label, top: event.currentTarget.getBoundingClientRect().top }); },
    onPointerLeave: () => setTip(null),
    onFocus: (event: React.FocusEvent) => { if (event.currentTarget.matches(':focus-visible')) setTip({ label, top: event.currentTarget.getBoundingClientRect().top }); },
    onBlur: () => setTip(null),
  };

  return <>
    <div className={`drawer-shade ${drawer ? 'open' : ''}`} onClick={onClose} aria-hidden="true"/>
    <aside ref={box} id="sidebar" className={`sidebar ${wide ? '' : 'mini'} ${drawer ? 'open' : ''} ${drag ? 'dragging' : ''}`} style={drag ? { transform: `translateX(${drag}px)` } : undefined}
      {...drawer ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Menu' } : {}} onScroll={() => setTip(null)}
      onTouchStart={event => { from.current = event.touches[0].clientX; }}
      onTouchMove={event => { if (drawer && from.current !== null) setDrag(Math.min(0, event.touches[0].clientX - from.current)); }}
      onTouchEnd={() => { if (drag < -60) onClose(); from.current = null; setDrag(0); }}>
      <div className="drawer-head"><span>Menu</span><button type="button" className="icon-button drawer-close" aria-label="Close menu" onClick={onClose}><X size={21}/></button></div>
      <nav ref={nav} aria-label="Main">
        {mark && <span className="nav-mark" style={{ transform: `translateY(${mark.top}px)`, height: mark.height }}/>}
        {groups(profile).map(({ title, href, items }) => <div className="nav-group" role="group" aria-label={title} key={title}>
          {href ? <Link href={href} className="nav-title" onClick={onClose} aria-current={pathname === href ? 'page' : undefined}>{title}</Link> : <div className="nav-title" aria-hidden="true">{title}</div>}
          {items.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className="nav-item" onClick={onClose} {...name(label)}
            aria-current={isHere(href, pathname) ? 'page' : undefined}><Icon size={21}/><span>{label}</span></Link>)}</div>)}
      </nav>
    </aside>
    {tip && !wide && <div className="nav-tip" style={{ top: tip.top }} aria-hidden="true">{tip.label}</div>}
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
