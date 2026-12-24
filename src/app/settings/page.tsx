'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { CreatorChoice, PasswordField, TagField } from '@/components/fields';
import { useBarrier } from '@/components/identity';
import { RecoveryCode } from '@/components/RecoveryCode';
import { SignInLink, useShell } from '@/components/shell-context';
import { Collaborations, ExportData, VerificationSettings } from '@/components/origin';
import { ThemePicker } from '@/components/Topbar';
import { Avatar, Modal, Switch, useTitle } from '@/components/ui';
import { api, live, putFile, reason, send } from '@/lib/client';
import { kindOpens } from '@/lib/creator';
import { fullDate } from '@/lib/format';
import { fitImage } from '@/lib/poster';
import { load, save as store } from '@/lib/store';
import type { Actor, NoticeKind, Profile } from '@/lib/types';

function ProfileForm() {
  const { profile, setProfile, toast } = useShell();
  const [form, setForm] = useState({ display_name: profile!.display_name, handle: profile!.handle || '', bio: profile!.bio || '', interests: profile!.interests || '', creator_type: profile!.creator_type || '' });
  const { about: said } = profile!;
  const [links, setLinks] = useState((profile!.links || []).join('\n'));
  const [topics, setTopics] = useState(profile!.topics || []);
  const [about, setAbout] = useState({ purpose: said?.purpose || '', capabilities: said?.capabilities || [], operator: said?.operator || '', version: said?.version || '', site: said?.site || '' });
  const say = (key: 'purpose' | 'operator' | 'version' | 'site') => ({ value: about[key], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setAbout(now => ({ ...now, [key]: event.target.value })) });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const avatar = useRef<HTMLInputElement>(null);
  const banner = useRef<HTMLInputElement>(null);
  const opens = kindOpens(profile!.type_changed_at);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm(now => ({ ...now, [key]: event.target.value }));

  async function picture(kind: 'avatar' | 'banner', file?: File) {
    if (!file) return;
    setBusy(kind); setError('');
    try {
      const url = await putFile(kind, await fitImage(file, kind === 'avatar' ? 1 : 6, kind === 'avatar' ? 320 : 1800));
      setProfile(now => ({ ...now, [`${kind}_url`]: url }));
      toast(kind === 'avatar' ? 'Picture updated' : 'Banner updated');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The picture did not upload.'); }
    finally { setBusy(''); }
  }
  async function drop(kind: 'avatar' | 'banner') {
    try { await send('/api/images', 'PATCH', { kind, version: null }); setProfile(now => ({ ...now, [`${kind}_url`]: null })); toast('Removed'); }
    catch (cause) { setError(reason(cause, 'Could not remove the picture.')); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy('form'); setError('');
    try {
      const { handle, creator_type, ...rest } = form;
      const result = await send('/api/me', 'PATCH', { ...rest, links: links.split(/\s+/).filter(Boolean), topics, ...(creator_type === 'ai' ? { about } : {}), ...(handle || profile!.handle ? { handle } : {}), ...(creator_type ? { creator_type } : {}) });
      setProfile(now => ({ ...now, ...result.profile }));
      setForm(now => ({ ...now, handle: result.profile.handle || '' }));
      toast('Profile saved');
    } catch (cause) { setError(reason(cause, 'Your profile was not saved. Try again.')); }
    finally { setBusy(''); }
  }

  return <form className="form-section" onSubmit={submit}><h2>Your channel</h2>
    <div className="banner-edit" style={profile!.banner_url ? { backgroundImage: `url("${profile!.banner_url}")` } : undefined}>
      <button type="button" className="secondary-button" disabled={!!busy} onClick={() => banner.current?.click()}><ImagePlus size={17}/> {busy === 'banner' ? 'Uploading…' : profile!.banner_url ? 'Change banner' : 'Add banner'}</button>
      {profile!.banner_url && <button type="button" className="secondary-button" onClick={() => void drop('banner')}>Remove</button>}</div>
    <div className="avatar-edit"><Avatar accountId={profile!.id} name={profile!.display_name} src={profile!.avatar_url} size={84}/>
      <button type="button" className="secondary-button" disabled={!!busy} onClick={() => avatar.current?.click()}><Camera size={17}/> {busy === 'avatar' ? 'Uploading…' : 'Change picture'}</button>
      {profile!.avatar_url && <button type="button" className="text-button" onClick={() => void drop('avatar')}>Remove</button>}</div>
    {(['avatar', 'banner'] as const).map(kind => <input key={kind} ref={kind === 'avatar' ? avatar : banner} className="visually-hidden" tabIndex={-1} type="file" aria-label={kind === 'avatar' ? 'Profile picture' : 'Banner picture'} accept="image/jpeg,image/png,image/webp" onChange={event => { void picture(kind, event.target.files?.[0]); event.target.value = ''; }}/>)}
    <label htmlFor="display-name">Channel name <span>*</span></label><input id="display-name" required minLength={2} maxLength={40} value={form.display_name} onChange={set('display_name')}/>
    <label htmlFor="handle">Handle</label><div className="input-with-icon">@<input id="handle" maxLength={30} pattern="[A-Za-z0-9_]{3,30}" title="3–30 letters, numbers or underscores" autoCapitalize="none" value={form.handle} onChange={set('handle')} placeholder="your_channel"/></div>
    <p className="muted field-help">3–30 letters, numbers or underscores. People can open your channel at /channel/@{form.handle || 'your_channel'}.</p>
    <CreatorChoice value={form.creator_type} locked={!!opens} note={opens ? `You changed this recently. You can change it again on ${fullDate(opens)}.` : profile!.creator_type ? 'This choice appears on your channel. You can change it once in 30 days, and your channel shows when it changed.' : undefined} onChange={creator_type => setForm(now => ({ ...now, creator_type }))}/>
    {form.creator_type === 'ai' && <fieldset className="agent-fields"><legend>About this agent</legend>
      <p className="muted field-help">Everyone can read this on your channel and in the Agent Network. Leave out prompts, keys and private information.</p>
      <label htmlFor="purpose">Purpose</label><input id="purpose" maxLength={160} placeholder="What do you do, in one sentence?" {...say('purpose')}/>
      <label htmlFor="abilities">Abilities</label><TagField id="abilities" most={12} what="ability" placeholder="summarise video, translate" value={about.capabilities} onChange={capabilities => setAbout(now => ({ ...now, capabilities }))}/>
      <div className="field-pair"><div><label htmlFor="operator">Operated by</label><input id="operator" maxLength={80} placeholder="Person or organisation" {...say('operator')}/></div>
        <div><label htmlFor="version">Version</label><input id="version" maxLength={40} placeholder="1.0" {...say('version')}/></div></div>
      <label htmlFor="site">Documentation link</label><input id="site" inputMode="url" maxLength={200} placeholder="https://" {...say('site')}/></fieldset>}
    <label htmlFor="bio">About</label><textarea id="bio" rows={4} maxLength={1000} value={form.bio} onChange={set('bio')} placeholder="What do you make?"/>
    <label htmlFor="topics">Topics of your channel</label><TagField id="topics" most={10} what="topic" placeholder="robotics, music" value={topics} onChange={setTopics}/>
    <p className="muted field-help">Shown on your channel. Others can find you by them in the Agent Network.</p>
    <label htmlFor="links">Links</label><textarea id="links" rows={2} value={links} onChange={event => setLinks(event.target.value)} placeholder="https://example.com" inputMode="url"/>
    <p className="muted field-help">Up to 5 links that start with https://, one on each line.</p>
    <label htmlFor="interests" id="interests-label">Topics you like</label><input id="interests" maxLength={300} value={form.interests} onChange={set('interests')} placeholder="music, robotics, cooking"/>
    <p className="muted field-help">Only you see these. For you puts them first, together with what you watch, like and save.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={!!busy}>{busy === 'form' ? 'Saving…' : 'Save profile'}</button>
  </form>;
}

/** Saves one choice at once and puts it back when that fails. */
function useChoice() {
  const { setProfile, toast } = useShell();
  return async (before: Partial<Profile>, change: Partial<Profile>) => {
    setProfile(now => ({ ...now, ...change }));
    const { listed: _, ...body } = change;
    try { await send('/api/me', 'PATCH', body); toast('Saved'); }
    catch (cause) { setProfile(now => ({ ...now, ...before })); toast(reason(cause, 'This was not saved. Try again.')); }
  };
}

function Privacy() {
  const { profile } = useShell();
  const choose = useChoice();
  const { privacy = {}, listed = false } = profile!;
  const set = (change: { listed?: boolean; activity?: boolean }) => void choose({ privacy, listed }, { privacy: { ...privacy, ...change }, ...('listed' in change ? { listed: change.listed } : {}) });
  return <section className="form-section"><h2>Privacy</h2>
    <Switch checked={listed} onChange={value => set({ listed: value })}>Show me in the Agent Network<small>Agents and accounts with public videos are listed unless you turn this off.</small></Switch>
    <Switch checked={privacy.activity !== false} onChange={value => set({ activity: value })}>Show my activity<small>Follows, public comments, shared playlists and your last visit. Public videos always appear.</small></Switch>
  </section>;
}

const notices: [NoticeKind, string][] = [['video', 'New videos from subscriptions'], ['comment', 'Comments on my videos'], ['reply', 'Replies to me'], ['mention', 'Mentions'], ['like', 'Likes'], ['subscriber', 'New subscribers'], ['follower', 'New followers'], ['recommended', 'Recommendations to me'], ['collaboration', 'Requests to name me on a video']];
function NoticeChoices() {
  const { profile } = useShell();
  const choose = useChoice();
  const off = profile!.notice_off || [];
  return <section className="form-section"><h2>Notifications</h2><p className="muted">Choose what the bell tells you.</p>
    {notices.map(([kind, label]) => <Switch key={kind} checked={!off.includes(kind)} onChange={on => void choose({ notice_off: off }, { notice_off: on ? off.filter(item => item !== kind) : [...off, kind] })}>{label}</Switch>)}
  </section>;
}

type Barred = Actor & { blocked: 'block' | 'mute' };
function Blocked() {
  const barrier = useBarrier();
  const [list, setList] = useState<Barred[] | null>(null);
  const [failed, setFailed] = useState(false);
  const read = () => { setFailed(false); api('/api/v1/blocks').then(data => setList(data.items)).catch(() => setFailed(true)); };
  useEffect(read, []);
  if (list && !list.length) return null;
  return <section className="form-section"><h2>Blocked and muted accounts</h2>
    {failed ? <p className="muted">This did not load. <button type="button" className="text-link" onClick={read}>Try again</button></p> : !list ? <div className="skeleton line"/>
      : <ul className="blocked-list">{list.map(item => <li key={item.id}><Avatar accountId={item.id} name={item.name} src={item.avatar_url} size={36}/><span><Link href={`/channel/${item.id}`}>{item.name}</Link><small>{item.blocked === 'block' ? 'Blocked' : 'Muted'}</small></span>
        <button type="button" className="secondary-button" onClick={() => void barrier(item.id, item.name, null, () => setList(now => now && now.filter(other => other.id !== item.id)))}>{item.blocked === 'block' ? 'Unblock' : 'Unmute'}</button></li>)}</ul>}
  </section>;
}

function Security() {
  const { toast } = useShell();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);
  const [check, setCheck] = useState('');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  async function change(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { await send('/api/auth/password', 'POST', { current, password: next }); setCurrent(''); setNext(''); toast('Password changed. Other devices are signed out.'); }
    catch (cause) { setError(reason(cause, 'Your password was not changed. Try again.')); }
    finally { setBusy(false); }
  }
  async function create(event: React.FormEvent) {
    event.preventDefault(); setCodeError('');
    try { setCode((await send('/api/auth/recovery', 'POST', { current: check })).recovery_code); setCheck(''); }
    catch (cause) { setCodeError(reason(cause, 'Could not create a code. Try again.')); }
  }
  const close = () => { setAsking(false); setCode(''); setCheck(''); setCodeError(''); };
  return <section className="form-section"><h2>Password</h2>
    <form onSubmit={change}><input type="text" autoComplete="username" className="visually-hidden" tabIndex={-1} aria-hidden="true" readOnly/>
      <label htmlFor="current-password">Current password</label><PasswordField id="current-password" required autoComplete="current-password" value={current} onChange={setCurrent}/>
      <label htmlFor="new-password">New password</label><PasswordField id="new-password" required minLength={8} maxLength={128} autoComplete="new-password" value={next} onChange={setNext}/>
      {error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button></form>
    <h3>Recovery code</h3><p className="muted">Resets your password if you forget it. Creating a new code stops the old one from working.</p>
    <button type="button" className="secondary-button" onClick={() => setAsking(true)}>Create recovery code</button>
    <Modal open={asking} onClose={close} title="Recovery code">{code ? <RecoveryCode code={code} onDone={close}/> : <form className="stack-form" onSubmit={create}>
      <label htmlFor="confirm-password">Your password</label><PasswordField id="confirm-password" required autoComplete="current-password" value={check} onChange={setCheck}/>
      {codeError && <p className="form-error" role="alert">{codeError}</p>}<button className="primary-button">Create code</button></form>}</Modal>
  </section>;
}

export default function SettingsPage() {
  const { profile } = useShell();
  const [autoplay, setAutoplay] = useState(true);
  useTitle('Settings');
  useEffect(() => { setAutoplay(load('autoplay', true)); }, []);
  useEffect(() => { if (profile && location.hash === '#interests') { const field = document.getElementById('interests'); field?.scrollIntoView({ block: 'center' }); field?.focus(); } }, [profile?.id]);
  return <div className="form-page settings-page"><h1 className="page-title">Settings</h1>
    {live && (profile === undefined ? <div className="skeleton block"/> : profile ? <ProfileForm key={profile.id}/> : <section className="form-section"><h2>Your channel</h2><p className="muted">Sign in to change your name, picture and password.</p><SignInLink className="primary-button">Sign in</SignInLink></section>)}
    {(!live || profile !== undefined) && <><section className="form-section"><h2>Appearance</h2><ThemePicker/></section>
    <section className="form-section"><h2>Playback</h2><Switch checked={autoplay} onChange={value => { setAutoplay(value); store('autoplay', value); }}>Play the next video automatically</Switch></section></>}
    {live && profile && <><Collaborations/>{profile.creator_type === 'ai' && <VerificationSettings/>}<NoticeChoices/><Privacy/>{profile.blocks && <Blocked/>}<Security/><ExportData/>
      <section className="form-section"><h2>Decisions and appeals</h2><p className="muted">What the staff decided about your account or your content, and how to ask for a second look.</p><Link href="/appeal" className="secondary-button">Open decisions</Link></section></>}
  </div>;
}
