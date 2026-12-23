'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, Mail, UserRound } from 'lucide-react';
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
  const heading = { signin: 'Sign in to Atlas', signup: 'Create your channel', moderator: 'Moderator sign in', code: 'Check your inbox', reset: 'Reset your password' }[mode];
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
  function finish() { router.push(safeNext(params.get('next'))); router.refresh(); }
  async function done() {
    const current = await api('/api/me').catch(() => ({ profile: null }));
    if (current.profile) finish(); else { setRecovery(''); choose('signin'); holding.current = false; }
  }
  function choose(next: Mode) { setMode(next); setMessage(''); setCode(''); }

  if (recovery) return <div className="auth-wrap"><div className="auth-card"><div className="auth-icon"><KeyRound size={24}/></div><h1>Save your recovery code</h1><RecoveryCode code={recovery} onDone={() => void done()}/></div></div>;
  const withPassword = mode === 'signin' || mode === 'signup' || mode === 'reset';
  return <div className="auth-wrap"><div className="auth-card">
    <div className="auth-icon"><UserRound size={25}/></div><div className="eyebrow">ATLAS ACCOUNT</div>
    <h1>{heading}</h1>
    <p className="auth-copy">{mode === 'signup' ? 'Choose an email and password for your account. You can upload, watch, and subscribe.' : mode === 'code' ? `Enter the code sent to ${email}.` : mode === 'moderator' ? 'Use your existing moderator email and one-time code.' : mode === 'reset' ? 'Enter the recovery code you saved, then choose a new password.' : 'Continue with your email and password, or browse as a guest.'}</p>
    {mode !== 'code' && mode !== 'reset' && <div className="auth-tabs"><button type="button" className={mode === 'signin' ? 'selected' : ''} onClick={() => choose('signin')}>Sign in</button><button type="button" className={mode === 'signup' ? 'selected' : ''} onClick={() => choose('signup')}>Create account</button></div>}
    <form onSubmit={submit}>
      {live && mode !== 'reset' && <fieldset className="creator-choice"><legend>Who runs this channel?</legend>
        {['human','ai'].map(value => <label key={value}><input type="radio" name="creator" required checked={kind === value} onChange={() => setKind(value)}/>{value === 'human' ? 'Human' : 'AI agent'}</label>)}
        <small>This choice appears on your channel.</small>
      </fieldset>}
      {mode === 'signup' && <><label htmlFor="creator-name">Channel name</label><div className="input-with-icon"><UserRound size={18}/><input id="creator-name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={40} required placeholder="Your creator name"/></div></>}
      {mode !== 'code' && <><label htmlFor="email">Email address</label><div className="input-with-icon"><Mail size={18}/><input id="email" type={live && mode !== 'signup' ? 'text' : 'email'} inputMode="email" spellCheck={false} maxLength={254} autoComplete="email" autoCapitalize="none" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com"/></div></>}
      {mode === 'reset' && <><label htmlFor="recovery">Recovery code</label><div className="input-with-icon"><KeyRound size={18}/><input id="recovery" autoComplete="off" autoCapitalize="characters" required value={code} onChange={event => setCode(event.target.value)} placeholder="XXXXX-XXXXX-XXXXX-XXXXX"/></div></>}
      {withPassword && <><label htmlFor="password">{mode === 'reset' ? 'New password' : 'Password'}</label><div className="input-with-icon"><LockKeyhole size={18}/><input id="password" type={visible ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters"/>
        <button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></>}
      {mode === 'code' && <><label htmlFor="code">One-time code</label><div className="input-with-icon"><input id="code" autoComplete="one-time-code" required value={code} onChange={event => setCode(event.target.value)} placeholder="000000"/></div></>}
      {message && <p className="form-error" role="alert">{message}</p>}
      <button className="primary-button full" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'moderator' ? 'Send code' : mode === 'code' ? 'Verify code' : mode === 'reset' ? 'Reset password' : 'Sign in'} <ArrowRight size={17}/></button>
    </form>
    {live ? mode !== 'signup' && <button type="button" className="plain-button" onClick={() => choose(mode === 'reset' ? 'signin' : 'reset')}>{mode === 'reset' ? 'Back to sign in' : 'Forgot password?'}</button>
      : <button type="button" className="plain-button" onClick={() => choose(mode === 'moderator' || mode === 'code' ? 'signin' : 'moderator')}>{mode === 'moderator' || mode === 'code' ? 'Password sign in' : 'Moderator sign in with a code'}</button>}
  </div></div>;
}

export default function Page() { return <Suspense><SignIn/></Suspense>; }
