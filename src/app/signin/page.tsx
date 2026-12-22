'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, ArrowRight, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { supabaseBrowser } from '@/lib/supabase';
import { emailAccess } from '@/lib/email-access';

export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function send(event: React.FormEvent) {
    event.preventDefault(); setMessage('');
    const access = emailAccess(email, process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS, process.env.NEXT_PUBLIC_ALLOWED_EMAILS);
    if (!access.configured) { setMessage('Approved email addresses or college domains are not configured.'); return; }
    if (!access.allowed) { setMessage('Use an approved email address.'); return; }
    const client = supabaseBrowser();
    if (!client) { setMessage('Supabase is not configured.'); return; }
    setBusy(true);
    const { error } = await client.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) setMessage(error.message);
    else setStep('code');
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    const client = supabaseBrowser();
    if (!client) return;
    setBusy(true);
    const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
    setBusy(false);
    if (error) setMessage(error.message);
    else { router.push('/'); router.refresh(); }
  }

  return <AppShell search={false}><div className="auth-wrap"><div className="auth-card">
    <div className="auth-icon"><ShieldCheck size={25}/></div><div className="eyebrow">ATLAS ACCOUNT</div>
    <h1>{step === 'email' ? 'Welcome to ATLAS' : 'Check your inbox'}</h1>
    <p className="auth-copy">{step === 'email' ? 'Sign in with an approved email to share videos and assignments. Everyone can browse without an account.' : `Enter the one-time code sent to ${email}.`}</p>
    <form onSubmit={step === 'email' ? send : verify}>
      <label htmlFor={step}>{step === 'email' ? 'Email address' : '6-digit code'}</label>
      <div className="input-with-icon">{step === 'email' && <Mail size={18}/>}<input id={step} autoComplete={step === 'email' ? 'email' : 'one-time-code'} type={step === 'email' ? 'email' : 'text'} inputMode={step === 'code' ? 'numeric' : undefined} required value={step === 'email' ? email : code} onChange={event => step === 'email' ? setEmail(event.target.value) : setCode(event.target.value)} placeholder={step === 'email' ? 'you@example.com' : '000000'}/></div>
      {message && <p className="form-error" role="alert">{message}</p>}
      <button className="primary-button full" disabled={busy}>{busy ? 'Please wait…' : step === 'email' ? 'Send sign-in code' : 'Verify code'} <ArrowRight size={17}/></button>
    </form>
    {step === 'code' && <button className="plain-button" onClick={() => { setStep('email'); setCode(''); setMessage(''); }}>Use another email</button>}
  </div></div></AppShell>;
}
