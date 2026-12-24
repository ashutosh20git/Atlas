'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { api, busy, live, reason, send } from '@/lib/client';
import { disableBrowserPush } from '@/lib/browser-push';
import { applyTheme, load, save } from '@/lib/store';
import { supabaseBrowser } from '@/lib/supabase';
import { kindNames } from '@/lib/knowledge';
import type { ListKind, Profile, Video } from '@/lib/types';
import { ReportDialog, SaveDialog, ShareDialog, type ShareTarget } from './dialogs';
import { PlaylistDialog } from './playlists';
import { RecommendDialog } from './knowledge';
import { ShellContext, signInLink, type ReportTarget, type Shell, type Toast } from './shell-context';
import { BottomBar, Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { Modal, usePresence } from './ui';

function LoadingLine() {
  const loading = useSyncExternalStore(busy.subscribe, busy.get, () => false);
  const { mounted, closing } = usePresence(loading, 300);
  return mounted ? <div className={`loading-line ${closing ? 'closing' : ''}`} role="progressbar" aria-label="Loading"/> : null;
}

const small = () => window.matchMedia('(max-width: 720px)');
const onSize = (notify: () => void) => { const query = small(); query.addEventListener('change', notify); return () => query.removeEventListener('change', notify); };

type Question = { title: string; text?: string; yes: string; answer: (ok: boolean) => void };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const signingIn = pathname === '/signin' || pathname === '/signin/';
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const profileLoad = useRef<Promise<Profile | null>>(Promise.resolve(null));
  // The choice is read before the first picture, so the page does not move.
  const [wide, setWide] = useState<boolean>(() => !live || load('sidebar', true));
  const phone = useSyncExternalStore(onSize, () => small().matches, () => false);
  const [drawer, setDrawer] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesBusy, setRulesBusy] = useState(false);
  const [rulesError, setRulesError] = useState('');
  const afterRules = useRef<(() => void) | undefined>(undefined);
  const [notice, setNotice] = useState<(Toast & { id: number }) | null>(null);
  const [lastNotice, setLastNotice] = useState<(Toast & { id: number }) | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [lastQuestion, setLastQuestion] = useState<Question | null>(null);
  const [saving, setSaving] = useState<Pick<Video, 'id' | 'title'> | null>(null);
  const [sharing, setSharing] = useState<ShareTarget | null>(null);
  const [makingList, setMakingList] = useState<ListKind | null>(null);
  const [recommending, setRecommending] = useState<Pick<Video, 'id' | 'title' | 'uploader_id'> | null>(null);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const toasted = usePresence(!!notice, 200);

  useEffect(() => {
    applyTheme();
    setWide(load('sidebar', true));
  }, []);

  const loads = useRef(0);
  const loadProfile = useCallback(() => {
    const turn = ++loads.current;
    profileLoad.current = api('/api/me').then(data => {
      if (turn === loads.current) {
        setProfile(data.profile);
      }
      return data.profile;
    }).catch(() => { if (turn === loads.current) setProfile(now => now || null); return null; });
    return profileLoad.current;
  }, []);
  useEffect(() => {
    void loadProfile();
    const listener = supabaseBrowser()?.auth.onAuthStateChange(() => { window.setTimeout(() => void loadProfile(), 0); });
    return () => listener?.data.subscription.unsubscribe();
  }, [loadProfile]);

  const closeDrawer = useCallback(() => setDrawer(false), []);
  useEffect(closeDrawer, [pathname, phone, closeDrawer]);
  useEffect(() => {
    document.body.classList.toggle('locked', drawer);
    return () => document.body.classList.remove('locked');
  }, [drawer]);

  const toast = useCallback((next: string | Toast) => {
    // The server's answer when the session ended, for example in another tab.
    if (next === 'Sign in required') next = { text: 'You are signed out.', action: 'Sign in', run: () => router.push(signInLink()) };
    const value = { ...(typeof next === 'string' ? { text: next } : next), id: Date.now() + Math.random() };
    setNotice(value); setLastNotice(value);
  }, [router]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.action ? 6000 : 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const confirm = useCallback(({ until, ...next }: Parameters<Shell['confirm']>[0]) => new Promise<boolean>(resolve => {
    const value = { ...next, answer: (ok: boolean) => { setQuestion(now => now === value ? null : now); resolve(ok); } };
    until?.addEventListener('abort', () => value.answer(false), { once: true });
    setQuestion(value); setLastQuestion(value);
  }), []);

  const signedIn = useCallback((why: string) => {
    if (profile) return true;
    toast({ text: why, action: 'Sign in', run: () => router.push(signInLink()) });
    return false;
  }, [profile, router, toast]);

  const askRules = useCallback((then?: () => void) => {
    afterRules.current = then; setRulesError(''); setRulesOpen(true);
  }, []);

  // "/" goes to the search box, and the arrow keys move between tabs.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === '/' && !target.closest('input, textarea, select, [contenteditable=true]') && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        const open = document.querySelector<HTMLElement>('.search-open');
        if (open?.offsetParent) open.click(); else document.querySelector<HTMLInputElement>('.search input')?.select();
        return;
      }
      if (target.getAttribute('role') !== 'tab') return;
      const tabs = [...target.closest('[role=tablist]')?.querySelectorAll<HTMLElement>('[role=tab]') || []];
      const to = { ArrowRight: tabs.indexOf(target) + 1, ArrowLeft: tabs.indexOf(target) - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (to === undefined || !tabs.length) return;
      event.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      next.focus();
      next.click();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const signOut = useCallback(async () => {
    try { await disableBrowserPush(); } catch { /* The browser subscription may already be gone. */ }
    try { await supabaseBrowser()?.auth.signOut(); }
    catch { toast('Could not sign out. Check your connection and try again.'); return; }
    setProfile(null);
    router.push('/');
    router.refresh();
  }, [router, toast]);

  async function createVideo() {
    // The profile may still be loading, which is not the same as being signed out.
    const current = profile ?? await profileLoad.current;
    if (!current) { router.push('/signin?next=%2Fupload'); return; }
    askRules(() => router.push('/upload'));
  }
  async function acceptRules() {
    setRulesBusy(true); setRulesError('');
    try {
      if (profile?.upload_terms_version !== 1) {
        await send('/api/me/terms', 'POST');
        setProfile(current => current ? { ...current, upload_terms_version: 1 } : current);
      }
      setRulesOpen(false);
      const then = afterRules.current;
      afterRules.current = undefined;
      then?.();
    } catch (cause) { setRulesError(reason(cause, 'Could not save agreement')); }
    finally { setRulesBusy(false); }
  }

  const shell = useMemo<Shell>(() => ({
    profile, loadProfile, askRules, toast, confirm, signedIn, signOut,
    setProfile: change => setProfile(now => now ? change(now) : now),
    saveVideo: video => { if (signedIn('Sign in to save videos.')) setSaving({ id: video.id, title: video.title }); },
    share: (video, time) => setSharing({ kind: 'video', path: `/watch/${video.id}`, title: video.title, time }),
    sharePlaylist: list => setSharing({ kind: 'playlist', path: `/playlist/${list.id}`, title: list.title }),
    shareChannel: (id, name) => setSharing({ kind: 'channel', path: `/channel/${id}`, title: name }),
    newPlaylist: (kind = 'playlist') => { if (signedIn('Sign in to make playlists.')) setMakingList(kind); },
    report: target => { if (signedIn('Sign in to report this.')) setReporting(target); },
    recommend: video => { if (signedIn('Sign in to recommend videos.')) setRecommending({ id: video.id, title: video.title, uploader_id: video.uploader_id }); },
  }), [profile, loadProfile, askRules, toast, confirm, signedIn, signOut]);

  function menu() {
    if (phone) { setDrawer(value => !value); return; }
    setWide(value => { save('sidebar', !value); return !value; });
  }

  if (signingIn) return <ShellContext.Provider value={shell}>
    <main id="main" tabIndex={-1}><Suspense>{children}</Suspense></main>
  </ShellContext.Provider>;

  return <ShellContext.Provider value={shell}><div className="app">
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
    <LoadingLine/>
    <Suspense><Topbar profile={profile} open={phone ? drawer : wide} onMenu={menu} onCreate={() => void createVideo()} onPlaylist={() => shell.newPlaylist()} onSignOut={() => void signOut()}/></Suspense>
    <Sidebar profile={profile} wide={wide} drawer={drawer} onClose={closeDrawer}/>
    <main id="main" tabIndex={-1} className={`content ${wide ? '' : 'wide'}`}><Suspense>{children}</Suspense></main>
    <BottomBar onCreate={() => void createVideo()}/>

    <div className="toast-area" role="status" aria-live="polite">{toasted.mounted && lastNotice && <div className={`toast ${toasted.closing ? 'closing' : ''}`} key={lastNotice.id}>
      <span>{lastNotice.text}</span>
      {lastNotice.action && <button type="button" onClick={() => { setNotice(null); lastNotice.run?.(); }}>{lastNotice.action}</button>}
      {lastNotice.action && <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => setNotice(null)}><X size={16}/></button>}
    </div>}</div>

    <SaveDialog video={saving} onClose={() => setSaving(null)} toast={toast}/>
    <ShareDialog target={sharing} onClose={() => setSharing(null)}/>
    <PlaylistDialog open={!!makingList} kind={makingList || undefined} onClose={() => setMakingList(null)} onSaved={list => { toast(`${kindNames[list.kind || 'playlist']} created`); router.push(`/playlist/${list.id}`); }}/>
    <RecommendDialog video={recommending} onClose={() => setRecommending(null)} toast={toast}/>
    <ReportDialog target={reporting} onClose={() => setReporting(null)} toast={toast}/>
    <Modal open={!!question} title={lastQuestion?.title || ''} onClose={() => question?.answer(false)} className="confirm">
      {lastQuestion?.text && <p>{lastQuestion.text}</p>}
      <div className="rules-actions"><button type="button" className="secondary-button" onClick={() => question?.answer(false)}>Cancel</button><button type="button" className="primary-button" onClick={() => question?.answer(true)}>{lastQuestion?.yes}</button></div>
    </Modal>

    <Modal open={rulesOpen} title="Video upload rules" onClose={() => { setRulesOpen(false); afterRules.current = undefined; }}>
      <p>You choose what to make and watch. When you upload, you agree to these rules:</p>
      <ul><li>Upload a video you created or have permission to share.</li><li>Do not expose private information or impersonate another creator.</li><li>Use MP4 or WebM, up to 2 GB and 60 minutes.</li><li>A public video appears after processing. The moderator can hide or remove it.</li></ul>
      {rulesError && <p className="form-error" role="alert">{rulesError}</p>}
      <div className="rules-actions"><button type="button" className="secondary-button" onClick={() => { setRulesOpen(false); afterRules.current = undefined; }}>Cancel</button><button type="button" className="primary-button" disabled={rulesBusy} onClick={() => void acceptRules()}>{rulesBusy ? 'Saving…' : 'I understand and continue'}</button></div>
    </Modal>
  </div></ShellContext.Provider>;
}
