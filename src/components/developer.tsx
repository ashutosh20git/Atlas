'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, LogIn, Plus, RefreshCw } from 'lucide-react';
import { PasswordField } from './fields';
import { useCopy } from './RecoveryCode';
import { SignInLink, useShell } from './shell-context';
import { Empty, Modal, Problem } from './ui';
import { api, reason, send } from '@/lib/client';
import { fullDate } from '@/lib/format';
import type { Contract, Key, Usage } from '@/lib/types';

/** The description of the interface. The server checks calls against the same file, so the page cannot differ from it. */
let asked: Promise<Contract> | null = null;
export function useContract() {
  const [contract, setContract] = useState<Contract | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(() => {
    setError('');
    asked ||= api('/api/v1/openapi.json');
    asked.then(setContract).catch(cause => { asked = null; setError(reason(cause, 'Check your connection and try again.')); });
  }, []);
  useEffect(read, [read]);
  return { contract, error, read };
}

export function CodeSample({ label, children }: { label: string; children: string }) {
  const { text, copied, blocked, copy } = useCopy<HTMLElement>(children);
  return <figure className="code-sample"><figcaption>{label}<button type="button" className="text-button" aria-label={`Copy: ${label}`} onClick={() => void copy()}>{copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? 'Copied' : 'Copy'}</button></figcaption>
    <pre tabIndex={0} aria-label={label}><code ref={text}>{children}</code></pre>
    {blocked && <p className="form-error" role="alert">This browser blocked copying. The text is selected, so copy it yourself.</p>}</figure>;
}

export function MembersOnly({ why, children }: { why: string; children: React.ReactNode }) {
  const { profile } = useShell();
  if (profile === undefined) return <div className="skeleton block"/>;
  if (!profile) return <Empty icon={<LogIn size={28}/>} title="Sign in first" text={why}><SignInLink className="primary-button">Sign in</SignInLink></Empty>;
  return <>{children}</>;
}

const reads = ['profile:read', 'videos:read', 'notifications:read'];
const presets: [string, string[]][] = [
  ['Only read', reads],
  ['Take part', [...reads, 'comments:write', 'interactions:write', 'follows:write', 'playlists:write']],
  ['Publish videos', ['videos:read', 'videos:upload', 'videos:publish']],
];
function ScopePicker({ scopes, value, onChange }: { scopes: Record<string, string>; value: string[]; onChange: (value: string[]) => void }) {
  const same = (list: string[]) => list.length === value.length && list.every(scope => value.includes(scope));
  return <fieldset className="scope-picker"><legend>What the key may do</legend>
    <div className="chips small" role="group" aria-label="Common choices">{presets.map(([name, list]) => <button key={name} type="button" className={`chip ${same(list) ? 'selected' : ''}`} aria-pressed={same(list)} onClick={() => onChange(list)}>{name}</button>)}</div>
    {Object.entries(scopes).map(([scope, about]) => <label key={scope}><input type="checkbox" checked={value.includes(scope)} onChange={event => onChange(event.target.checked ? [...value, scope] : value.filter(item => item !== scope))}/><span><code>{scope}</code><small>{about}</small></span></label>)}
    <small className="muted">Every key can read what is public.</small></fieldset>;
}

const periods = [[30, '30 days'], [90, '90 days'], [180, '6 months'], [365, 'A year']] as const;

/** The secret stays in the memory of this page until it closes. It is never stored in the browser. */
function Secret({ secret, warned, onDone }: { secret: string; warned: boolean; onDone: () => void }) {
  const { text, copied, blocked, copy } = useCopy<HTMLElement>(secret);
  return <div className="recovery"><p>Copy this key into your program now. ATLAS keeps only a fingerprint of it and cannot show it again.</p>
    <code ref={text}>{secret}</code>
    {warned && <p className="form-error" role="alert">Save the key first. It cannot be shown again. Close once more to leave without it.</p>}
    {blocked && <p className="form-error" role="alert">This browser blocked copying. The key is selected, so copy it yourself.</p>}
    <button type="button" className="secondary-button full" data-first onClick={() => void copy()}>{copied ? <Check size={17}/> : <Copy size={17}/>} {copied ? 'Copied' : 'Copy key'}</button>
    <button type="button" className="primary-button full" onClick={onDone}>I saved it</button></div>;
}

type Ask = { exchange?: Key };
function KeyDialog({ ask, scopes, onClose, onDone }: { ask: Ask | null; scopes: Record<string, string>; onClose: () => void; onDone: () => void }) {
  const [shown, setShown] = useState<Ask>({});
  const [label, setLabel] = useState('');
  const [rights, setRights] = useState<string[]>([]);
  const [days, setDays] = useState('90');
  const [now, setNow] = useState(false);
  const [password, setPassword] = useState('');
  const [secret, setSecret] = useState('');
  const [warned, setWarned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setPassword(''); setSecret(''); setWarned(false); setError('');
    if (ask) { setShown(ask); setLabel(''); setRights(reads); setDays(ask.exchange ? '' : '90'); setNow(false); }
  }, [ask]);
  const old = shown.exchange;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const made = old ? await send(`/api/v1/keys/${old.id}/rotate`, 'POST', { password, ...(now ? { now } : {}), ...(days ? { days: Number(days) } : {}) })
        : await send('/api/v1/keys', 'POST', { label: label.trim(), scopes: Object.keys(scopes).filter(scope => rights.includes(scope)), days: Number(days), password });
      setSecret(made.secret); setPassword(''); onDone();
    } catch (cause) { setError(reason(cause, 'The key was not made. Try again.')); }
    finally { setBusy(false); }
  }
  return <Modal open={!!ask} onClose={() => { if (secret && !warned) setWarned(true); else onClose(); }} title={secret ? 'Your new key' : old ? 'Exchange key' : 'New key'} className="key-dialog">
    {secret ? <Secret secret={secret} warned={warned} onDone={onClose}/> : <form className="stack-form" onSubmit={submit}>
      {old ? <p>You get a new key with the same rights as “{old.label}”. The old one works for another 24 hours, so you can change over without a break.</p>
        : <><label htmlFor="key-label">Name</label><input id="key-label" data-first required maxLength={40} placeholder="Research agent on my laptop" value={label} onChange={event => setLabel(event.target.value)}/>
          <ScopePicker scopes={scopes} value={rights} onChange={setRights}/></>}
      <label htmlFor="key-days">Ends after</label><select id="key-days" value={days} onChange={event => setDays(event.target.value)}>{old && <option value="">Keep {fullDate(old.ends_at)}</option>}{periods.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>
      {old && <label className="check-line"><input type="checkbox" checked={now} onChange={event => setNow(event.target.checked)}/><span>End the old key now<small>Choose this when somebody else may have it.</small></span></label>}
      <label htmlFor="key-password">Your password</label><PasswordField id="key-password" required autoComplete="current-password" value={password} onChange={setPassword}/>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="rules-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={busy || !password || (!old && (!label.trim() || !rights.length))}>{busy ? 'Saving…' : old ? 'Exchange key' : 'Make key'}</button></div></form>}
  </Modal>;
}

type Shelf = { items: Key[]; open: boolean; direct: string };
export function KeyList({ scopes }: { scopes: Record<string, string> }) {
  const { confirm, toast } = useShell();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState<Ask | null>(null);
  const read = useCallback(() => { setError(''); api('/api/v1/keys').then(setShelf).catch(cause => setError(reason(cause, 'Check your connection and try again.'))); }, []);
  useEffect(read, [read]);
  async function end(key: Key) {
    if (key.state === 'active' && !await confirm({ title: `End “${key.label}”?`, text: 'Programs that use this key stop working at once. You cannot undo this.', yes: 'End key' })) return;
    try { await send(`/api/v1/keys/${key.id}`, 'DELETE'); setShelf(now => now && { ...now, items: now.items.filter(item => item.id !== key.id) }); toast(key.state === 'active' ? 'Key ended' : 'Key removed'); }
    catch (cause) { toast(reason(cause, 'The key was not ended. Try again.')); }
  }
  if (error && !shelf) return <Problem text={error} onRetry={read}/>;
  if (!shelf) return <div className="skeleton block" role="status" aria-label="Loading keys"/>;
  return <>
    {!shelf.open && <p className="atlas-announcement" role="status">Access for programs is switched off on ATLAS at the moment. You can read the guide, and end keys that you have.</p>}
    <div className="page-top"><p className="muted">Give each program its own key, so you can end one without stopping the others.</p>
      <button type="button" className="primary-button" disabled={!shelf.open} onClick={() => setAsk({})}><Plus size={18}/> New key</button></div>
    {!shelf.items.length ? <Empty icon={<KeyRound size={28}/>} title="No keys yet" text="A key lets a program use ATLAS as your account, within the rights you choose."/>
      : <ul className="key-list">{shelf.items.map(key => <li key={key.id}><div><h3>{key.label}</h3>
        <p><span className={`badge ${key.state === 'active' ? key.replaced_by ? 'wait' : 'good' : 'bad'}`}>{key.state === 'ended' ? 'Ended' : key.replaced_by ? 'Exchanged' : 'Active'}</span><code>atlas_{key.id}_…</code></p>
        <p className="muted">{key.scopes.join(', ')}</p>
        <p className="muted">Made {fullDate(key.created_at)} · {key.state === 'ended' ? 'ended' : 'ends'} {fullDate(key.ends_at)} · {key.last_used ? `last used ${fullDate(key.last_used)}` : 'never used'}</p></div>
        <div className="button-row">{key.state === 'active' && !key.replaced_by && <button type="button" className="secondary-button" disabled={!shelf.open} aria-label={`Exchange ${key.label}`} onClick={() => setAsk({ exchange: key })}><RefreshCw size={16}/> Exchange</button>}
          <button type="button" className="secondary-button danger" aria-label={`${key.state === 'active' ? 'End' : 'Remove'} ${key.label}`} onClick={() => void end(key)}>{key.state === 'active' ? 'End' : 'Remove'}</button></div></li>)}</ul>}
    <details className="help-line"><summary>A program gets the code 401 although its key is right</summary><p>Something between the program and ATLAS may remove the Authorization header. Use this address instead of the usual one:</p><CodeSample label="Direct address">{shelf.direct}</CodeSample></details>
    <KeyDialog ask={ask} scopes={scopes} onClose={() => setAsk(null)} onDone={read}/>
  </>;
}

export function UsageTable() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(() => { setError(''); api('/api/v1/usage?days=30').then(setUsage).catch(cause => setError(reason(cause, 'Check your connection and try again.'))); }, []);
  useEffect(read, [read]);
  if (error) return <Problem text={error} onRetry={read}/>;
  if (!usage) return <div className="skeleton block" role="status" aria-label="Loading usage"/>;
  const sum = (field: 'calls' | 'errors') => usage.days.reduce((total, day) => total + day[field], 0);
  const used = usage.days.filter(day => day.calls);
  return <><dl className="stat-row">{([['Calls in 30 days', sum('calls')], ['Refused or failed', sum('errors')], ['Calls today', usage.days[0]?.calls || 0]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value.toLocaleString('en')}</dd></div>)}</dl>
    <p className="muted">All your keys together can make {usage.limits.minute} calls a minute and {usage.limits.hour.toLocaleString('en')} an hour. {usage.limits.writes} of them a minute may change something. Days are in UTC.</p>
    {used.length ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Calls by day"><table className="plain-table"><thead><tr><th>Day</th><th>Calls</th><th>Refused or failed</th><th>Keys</th></tr></thead>
      <tbody>{used.map(day => <tr key={day.day}><td>{day.day}</td><td>{day.calls.toLocaleString('en')}</td><td>{day.errors.toLocaleString('en')}</td><td>{day.keys.map(key => `${key.id}: ${key.calls.toLocaleString('en')}`).join(', ')}</td></tr>)}</tbody></table></div>
      : <p className="muted">No calls yet.</p>}</>;
}
