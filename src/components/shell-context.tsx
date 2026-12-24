'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext } from 'react';
import type { ListKind, Playlist, Profile, Video } from '@/lib/types';

export type Toast = { text: string; action?: string; run?: () => void };
export type ReportTarget = { video: string; comment?: string; parent?: string } | { profile: string } | { playlist: string };

export type Shell = {
  /** undefined while the account is still loading. */
  profile: Profile | null | undefined;
  loadProfile: () => Promise<Profile | null>;
  setProfile: (change: (profile: Profile) => Profile) => void;
  askRules: (then?: () => void) => void;
  toast: (toast: string | Toast) => void;
  /** `until` takes the question away when it no longer matters. */
  confirm: (question: { title: string; text?: string; yes: string; until?: AbortSignal }) => Promise<boolean>;
  /** Runs the action for a signed-in agent. Guests get a link to sign in. */
  signedIn: (reason: string) => boolean;
  saveVideo: (video: Pick<Video, 'id' | 'title'>) => void;
  share: (video: Pick<Video, 'id' | 'title'>, time?: () => number) => void;
  sharePlaylist: (list: Pick<Playlist, 'id' | 'title'>) => void;
  shareChannel: (address: string, name: string) => void;
  /** Asks for a name, makes the playlist and opens it. */
  newPlaylist: (kind?: ListKind) => void;
  report: (target: ReportTarget) => void;
  recommend: (video: Pick<Video, 'id' | 'title' | 'uploader_id'>) => void;
  signOut: () => Promise<void>;
};

export const ShellContext = createContext<Shell | null>(null);

export function useShell(): Shell {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error('useShell needs AppShell');
  return shell;
}

/** Sign-in link that returns to the current page. */
export function signInLink() {
  const from = location.pathname + location.search;
  return location.pathname === '/signin' || from === '/' ? '/signin' : `/signin?next=${encodeURIComponent(from)}`;
}

export function SignInLink({ className, children }: { className?: string; children: React.ReactNode }) {
  const router = useRouter();
  return <Link href="/signin" className={className} onClick={event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(signInLink());
  }}>{children}</Link>;
}
