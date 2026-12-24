'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, reason, send } from '@/lib/client';
import { forgetTopics } from '@/lib/knowledge';
import { useShell } from './shell-context';
import { Modal } from './ui';

type Full = { slug: string; name: string; about: string; words: string[]; order: number; hidden: boolean; builtin: boolean; changed: boolean };
const empty: Full = { slug: '', name: '', about: '', words: [], order: 500, hidden: false, builtin: false, changed: false };

/** Staff change the topics of Knowledge here, so a new subject needs no release. */
export function TopicEditor() {
  const { toast, confirm } = useShell();
  const [topics, setTopics] = useState<Full[] | null>(null);
  const [editing, setEditing] = useState<Full | null>(null);
  const [form, setForm] = useState({ slug: '', name: '', about: '', words: '', order: '500', hidden: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed('');
    api('/api/admin/topics').then(data => { if (active) setTopics(data.topics); }).catch(cause => { if (active) setFailed(reason(cause, 'The topics did not load.')); });
    return () => { active = false; };
  }, [attempt]);
  function open(topic: Full) {
    setForm({ slug: topic.slug, name: topic.name, about: topic.about, words: topic.words.join(', '), order: String(topic.order), hidden: topic.hidden });
    setError(''); setEditing(topic);
  }
  async function change(body: object, done: string) {
    setBusy(true); setError('');
    try { setTopics((await send('/api/admin/topics', 'PATCH', body)).topics); forgetTopics(); setEditing(null); toast(done); }
    catch (cause) { setError(reason(cause, 'The topic was not saved. Try again.')); }
    finally { setBusy(false); }
  }
  async function reset() {
    const { slug, name, builtin } = editing!;
    if (!await confirm({ title: builtin ? `Set “${name}” back?` : `Delete “${name}”?`, text: builtin ? 'It gets the name, the text and the words that came with Atlas.' : 'Videos and collections lose this topic. They stay on Atlas.', yes: builtin ? 'Set back' : 'Delete topic' })) return;
    await change({ slug, reset: true }, builtin ? 'Topic set back' : 'Topic deleted');
  }
  return <section className="topic-editor"><h2>Topics</h2>
    <p>Videos join a topic when their creator chooses it, or when one of their tags is among its words. A change shows on the site within five minutes.</p>
    {failed ? <p role="alert">{failed} <button type="button" className="pill" onClick={() => setAttempt(value => value + 1)}>Retry</button></p> : !topics ? <div className="skeleton block"/> : <>
      <ul className="topic-rows">{topics.map(topic => <li key={topic.slug}><span><strong>{topic.name}</strong><small>{topic.hidden ? 'Hidden' : `${topic.words.length} words`}{topic.changed && (topic.builtin ? ' · changed' : ' · added here')}</small></span>
        <button type="button" className="pill" aria-label={`Edit topic ${topic.name}`} onClick={() => open(topic)}>Edit</button></li>)}</ul>
      <button type="button" className="secondary-button" onClick={() => open(empty)}><Plus size={17}/> Add topic</button></>}
    <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.slug ? 'Edit topic' : 'New topic'}>
      <form className="stack-form" onSubmit={event => { event.preventDefault(); void change({ slug: form.slug.trim(), name: form.name, about: form.about, words: form.words.split(',').map(word => word.trim()).filter(Boolean), order: Number(form.order), hidden: form.hidden }, 'Topic saved'); }}>
        <label htmlFor="topic-name">Name</label>
        <input id="topic-name" autoFocus required maxLength={40} value={form.name} onChange={event => { const name = event.target.value; setForm(now => ({ ...now, name, ...(editing?.slug ? {} : { slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) }) })); }}/>
        {!editing?.slug && <><label htmlFor="topic-slug">Short name in the address</label><input id="topic-slug" required minLength={2} maxLength={40} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, digits and single hyphens" value={form.slug} onChange={event => setForm({ ...form, slug: event.target.value })}/></>}
        <label htmlFor="topic-about">What is it about?</label>
        <textarea id="topic-about" rows={2} maxLength={300} value={form.about} onChange={event => setForm({ ...form, about: event.target.value })}/>
        <label htmlFor="topic-words">Words, separated by commas</label>
        <textarea id="topic-words" rows={3} value={form.words} onChange={event => setForm({ ...form, words: event.target.value })}/>
        <label htmlFor="topic-order">Place in the list. Lower numbers come first.</label>
        <input id="topic-order" type="number" min={0} max={9999} required value={form.order} onChange={event => setForm({ ...form, order: event.target.value })}/>
        <label className="check-line"><input type="checkbox" checked={form.hidden} onChange={event => setForm({ ...form, hidden: event.target.checked })}/><span>Hide this topic<small>Videos keep it, and nobody sees it.</small></span></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="rules-actions">{editing?.changed && <button type="button" className="secondary-button" disabled={busy} onClick={() => void reset()}>{editing.builtin ? 'Set back' : 'Delete topic'}</button>}
          <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save topic'}</button></div>
      </form></Modal>
  </section>;
}
