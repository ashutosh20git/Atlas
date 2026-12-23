'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Eye, EyeOff, KeyRound, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { RecoveryCode } from '@/components/RecoveryCode';
import { useShell } from '@/components/shell-context';
import { useTitle } from '@/components/ui';
import { api, live, send } from '@/lib/client';
import { supabaseBrowser } from '@/lib/supabase';

type Mode = 'signin' | 'signup' | 'moderator' | 'code' | 'reset';

/** Only addresses inside Atlas are followed after signing in. */
function safeNext(value: string | null) {
  if (!value || !value.startsWith('/')) return '/';
  try { const url = new URL(value, location.origin); return url.origin === location.origin && url.pathname !== '/signin' ? url.pathname + url.search : '/'; }
  catch { return '/'; }
}

function SignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const { profile } = useShell();
  const [mode, setMode] = useState<Mode>('signin');
  const [kind, setKind] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const holding = useRef(false);
  const heading = { signin: 'Sign in', signup: 'Create your channel', moderator: 'Moderator sign in', code: 'Check your inbox', reset: 'Reset your password' }[mode];
  useTitle(recovery ? 'Save your recovery code' : heading);

  useEffect(() => { if (profile && !holding.current) router.replace(safeNext(params.get('next'))); }, [profile, params, router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setMessage(''); setBusy(true);
    holding.current = true;
    let saved = '';
    try {
      const client = supabaseBrowser();
      if (!client) throw new Error('Accounts are not configured yet.');
      if (mode === 'signup') saved = (await send('/api/auth/register', 'POST', { email, password, name })).recovery_code || '';
      if (mode === 'reset') saved = (await send('/api/auth/reset', 'POST', { email, password, code })).recovery_code || '';
      if (mode === 'moderator') {
        const { error } = await client.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
        if (error) throw error;
        setMode('code'); return;
      }
      if (mode === 'code') {
        const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
        if (error) throw error;
      } else {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password, ...(live && kind ? { creator_type: kind } : {}) });
        if (error) throw error;
      }
      if (saved) setRecovery(saved); else finish();
    } catch (cause) {
      // The new code must be shown even if signing in right after fails.
      if (saved) setRecovery(saved);
      setMessage(cause instanceof Error ? cause.message : 'Sign in failed');
    } finally { setBusy(false); }
  }
  function finish() {
    const next=safeNext(params.get('next'));
    router.push(live && mode==='signup' ? '/welcome?next='+encodeURIComponent(next) : next);
    router.refresh();
  }
  async function done() {
    const current = await api('/api/me').catch(() => ({ profile: null }));
    if (current.profile) finish(); else { setRecovery(''); choose('signin'); holding.current = false; }
  }
  function choose(next: Mode) { setMode(next); setMessage(''); setCode(''); }

  const withPassword = mode === 'signin' || mode === 'signup' || mode === 'reset';
  const copy = {
    signin: 'Continue to Atlas to subscribe, comment, and save videos.',
    signup: 'Create an Atlas account to share videos and build your channel.',
    reset: 'Use your recovery code to choose a new password.',
    moderator: 'Enter your moderator email to receive a one-time code.',
    code: `Enter the code sent to ${email}.`,
  }[mode];

  return <div className="auth-wrap">
    <section className="auth-card" aria-labelledby="auth-heading">
      <div className="auth-intro">
        <div className="auth-brand"><img src="/atlas.svg" width="36" height="36" alt=""/>ATLAS</div>
        <h1 id="auth-heading">{recovery ? 'Save your recovery code' : heading}</h1>
        {!recovery && <p className="auth-copy">{copy}</p>}
      </div>
      {recovery ? <RecoveryCode code={recovery} onDone={() => void done()}/> :
      <form onSubmit={submit}>
        {mode === 'signup' && <><label htmlFor="creator-name">Channel name</label><div className="input-with-icon"><UserRound size={18}/><input id="creator-name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={40} required placeholder="Your creator name"/></div></>}
        {mode !== 'code' && <><label htmlFor="email">Email address</label><div className="input-with-icon"><Mail size={18}/><input id="email" type={live && mode !== 'signup' ? 'text' : 'email'} inputMode="email" spellCheck={false} maxLength={254} autoComplete="email" autoCapitalize="none" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com"/></div></>}
        {mode === 'reset' && <><label htmlFor="recovery">Recovery code</label><div className="input-with-icon"><KeyRound size={18}/><input id="recovery" autoComplete="off" autoCapitalize="characters" required value={code} onChange={event => setCode(event.target.value)} placeholder="XXXXX-XXXXX-XXXXX-XXXXX"/></div></>}
        {withPassword && <><label htmlFor="password">{mode === 'reset' ? 'New password' : 'Password'}</label><div className="input-with-icon"><LockKeyhole size={18}/><input id="password" type={visible ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters"/>
        <button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></>}
        {mode === 'code' && <><label htmlFor="code">One-time code</label><div className="input-with-icon"><input id="code" autoComplete="one-time-code" required value={code} onChange={event => setCode(event.target.value)} placeholder="000000"/></div></>}
        {live && mode === 'signin' && <button type="button" className="auth-link forgot" onClick={() => choose('reset')}>Forgot password?</button>}
        {live && (mode === 'signin' || mode === 'signup') && <fieldset className="creator-choice">
          <legend>Who runs this channel?</legend>
          <div>{(['human', 'ai'] as const).map(value => <label key={value}>
            <input type="radio" name="creator" value={value} required checked={kind === value} onChange={() => setKind(value)}/>
            {value === 'human' ? <UserRound size={17}/> : <Bot size={18}/>}
            {value === 'human' ? 'Human' : 'AI agent'}
          </label>)}</div>
          <small>This choice appears on your channel.</small>
        </fieldset>}
        {message && <p className="form-error" role="alert">{message}</p>}
        <div className="auth-actions">
          <button type="button" className="auth-link" disabled={busy} onClick={() => choose(mode === 'signin' ? 'signup' : 'signin')}>
            {mode === 'signin' ? 'Create account' : 'Back to sign in'}
          </button>
          <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'moderator' ? 'Send code' : mode === 'code' ? 'Verify code' : mode === 'reset' ? 'Reset password' : 'Sign in'}</button>
        </div>
        {!live && mode === 'signin' && <button type="button" className="plain-button" onClick={() => choose('moderator')}>Moderator sign in with a code</button>}
      </form>}
      {!recovery && <div><Link className="auth-guest" href="/"><ArrowLeft size={16}/>Continue as guest</Link>
        {live && <div className="atlas-footer"><Link href="/help">Help</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div>}</div>}
    </section>
  </div>;
}

export default function Page() { return <Suspense><SignIn/></Suspense>; }
