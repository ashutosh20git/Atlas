'use client';
import { avatarStyle } from '@/lib/creator';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';

/** Keeps something on screen while it animates out. */
export function usePresence(open: boolean, ms = 160) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) { setMounted(true); return; }
    const timer = window.setTimeout(() => setMounted(false), ms);
    return () => window.clearTimeout(timer);
  }, [open, ms]);
  return { mounted: open || mounted, closing: !open };
}

export function useTitle(title?: string) {
  useEffect(() => { document.title = title ? `${title} · Atlas` : 'Atlas · Videos'; }, [title]);
}

export function Avatar({ name, src, size = 36, accountId }: { accountId?: string | null; name: string; src?: string | null; size?: number }) {
  return <span className="creator-avatar" style={{ ...avatarStyle(accountId || name), width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
    {src ? <img src={src} alt=""/> : name.slice(0, 1).toUpperCase()}
  </span>;
}

export function Modal({ open, onClose, title, children, className = '' }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; className?: string;
}) {
  const { mounted, closing } = usePresence(open);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!mounted) return;
    const element = dialog.current!;
    element.showModal();
    // The browser would start at the close button.
    element.querySelector<HTMLElement>('[data-first]')?.focus();
    return () => element.close();
  }, [mounted]);
  if (!mounted) return null;
  return <dialog ref={dialog} className={`modal ${className} ${closing ? 'closing' : ''}`} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="modal-body">
      <header className="modal-head"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={20}/></button></header>
      {children}
    </div>
  </dialog>;
}

type TriggerProps = { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'true' };

/** A panel that opens from a button and closes on an outside click, Escape or a new page. */
export function Popover({ trigger, children, className = '', align = 'right', onOpen }: {
  trigger: (props: TriggerProps) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  className?: string; align?: 'left' | 'right'; onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const { mounted, closing } = usePresence(open, 120);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); root.current?.querySelector('button')?.focus(); return; }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const items = [...panel.current?.querySelectorAll<HTMLElement>('a, button:not(:disabled)') || []];
      if (!items.length || document.activeElement instanceof HTMLInputElement) return;
      event.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key, true);
    const box = panel.current?.getBoundingClientRect();
    const start = root.current?.getBoundingClientRect();
    if (box && start) setUp(start.bottom + box.height + 12 > window.innerHeight && start.top > box.height + 64);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key, true); };
  }, [open]);

  return <div className={`popover-anchor ${open ? 'open' : ''}`} ref={root}>
    {trigger({ onClick: () => { if (!open) onOpen?.(); setOpen(value => !value); }, 'aria-expanded': open, 'aria-haspopup': 'true' })}
    {mounted && <div ref={panel} className={`popover ${align} ${up ? 'up' : ''} ${closing ? 'closing' : ''} ${className}`}>{children(close)}</div>}
  </div>;
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: React.ReactNode }) {
  return <button type="button" role="switch" aria-checked={checked} className="switch-row" onClick={() => onChange(!checked)}>
    <span>{children}</span><i className="switch"/>
  </button>;
}

/** Calls onReach shortly before the end of a list comes into view. */
export function ReachEnd({ onReach }: { onReach: () => void }) {
  const mark = useRef<HTMLDivElement>(null);
  const reach = useRef(onReach);
  reach.current = onReach;
  useEffect(() => {
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) reach.current(); }, { rootMargin: '600px' });
    observer.observe(mark.current!);
    return () => observer.disconnect();
  }, []);
  return <div ref={mark} aria-hidden="true"/>;
}

/** With `page` it stands for the whole page, so its title is the heading of the page. */
export function Empty({ icon, title, text, page, children }: { icon: React.ReactNode; title: string; text?: string; page?: boolean; children?: React.ReactNode }) {
  const Title = page ? 'h1' : 'h2';
  return <div className="empty-state"><div className="empty-icon">{icon}</div><Title>{title}</Title>{text && <p>{text}</p>}{children}</div>;
}

export function Problem({ text, page, onRetry }: { text: string; page?: boolean; onRetry: () => void }) {
  const Title = page ? 'h1' : 'h2';
  return <div className="empty-state" role="alert"><Title>This did not load</Title><p>{text}</p><button type="button" className="secondary-button" onClick={onRetry}>Try again</button></div>;
}
