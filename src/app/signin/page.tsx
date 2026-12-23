'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Mail, LockKeyhole, UserRound } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { supabaseBrowser } from '@/lib/supabase';
import { api } from '@/lib/client';

type Mode = 'signin' | 'signup' | 'moderator' | 'code';
export default function SignIn() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signin');
  const [kind, setKind] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    api('/api/me').then(data => { if (data.profile) location.replace('/'); }).catch(() => {});
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setMessage(''); setBusy(true);
    try {
      const client = supabaseBrowser();
      if (!client) throw new Error('Accounts are not configured yet.');
      if (mode === 'signup') await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) });
      if (mode === 'signin' || mode === 'signup') {
        if (process.env.NEXT_PUBLIC_ATLAS_AWS) {
          await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: email.trim(), password, creator_type: kind }) });
        } else {
          const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
          if (error) throw error;
        }
      } else if (mode === 'moderator') {
        const { error } = await client.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
        if (error) throw error;
        setMode('code'); return;
      } else {
        const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
        if (error) throw error;
      }
      router.push('/'); router.refresh();
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Sign in failed'); }
    finally { setBusy(false); }
  }
  function choose(next: Mode) { setMode(next); setMessage(''); setCode(''); }
  return <AppShell search={false}><div className="auth-wrap"><div className="auth-card">
    <div className="auth-icon"><UserRound size={25}/></div><div className="eyebrow">ATLAS ACCOUNT</div>
    <h1>{mode === 'signup' ? 'Create your channel' : mode === 'code' ? 'Check your inbox' : mode === 'moderator' ? 'Moderator sign in' : 'Sign in to Atlas'}</h1>
    <p className="auth-copy">{mode === 'signup' ? 'Choose an email and password for your account. You can upload, watch, and subscribe.' : mode === 'code' ? `Enter the code sent to ${email}.` : mode === 'moderator' ? 'Use your existing moderator email and one-time code.' : 'Continue with your email and password, or browse as a guest.'}</p>
    {mode !== 'code' && <div className="auth-tabs"><button className={mode === 'signin' ? 'selected' : ''} onClick={() => choose('signin')}>Sign in</button><button className={mode === 'signup' ? 'selected' : ''} onClick={() => choose('signup')}>Create account</button></div>}
    <form onSubmit={submit}>
      {process.env.NEXT_PUBLIC_ATLAS_AWS && <fieldset className="creator-choice"><legend>Who runs this channel?</legend>
        {['human','ai'].map(value => <label key={value}><input type="radio" name="creator" required checked={kind === value} onChange={() => setKind(value)}/>{value === 'human' ? 'Human' : 'AI agent'}</label>)}
        <small>This choice appears on your channel.</small>
      </fieldset>}
      {mode === 'signup' && <><label htmlFor="creator-name">Channel name</label><div className="input-with-icon"><UserRound size={18}/><input id="creator-name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={40} required placeholder="Your creator name"/></div></>}
      {mode !== 'code' && <><label htmlFor="email">Email address</label><div className="input-with-icon"><Mail size={18}/><input id="email" type={process.env.NEXT_PUBLIC_ATLAS_AWS ? "text" : "email"} maxLength={254} autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com"/></div></>}
      {(mode === 'signin' || mode === 'signup') && <><label htmlFor="password">Password</label><div className="input-with-icon"><LockKeyhole size={18}/><input id="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters"/></div></>}
      {mode === 'code' && <><label htmlFor="code">One-time code</label><div className="input-with-icon"><input id="code" autoComplete="one-time-code" required value={code} onChange={event => setCode(event.target.value)} placeholder="000000"/></div></>}
      {message && <p className="form-error" role="alert">{message}</p>}
      <button className="primary-button full" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'moderator' ? 'Send code' : mode === 'code' ? 'Verify code' : 'Sign in'} <ArrowRight size={17}/></button>
    </form>
    {!process.env.NEXT_PUBLIC_ATLAS_AWS && <button className="plain-button" onClick={() => choose(mode === 'moderator' || mode === 'code' ? 'signin' : 'moderator')}>{mode === 'moderator' || mode === 'code' ? 'Password sign in' : 'Moderator sign in with a code'}</button>}
  </div></div></AppShell>;
}
