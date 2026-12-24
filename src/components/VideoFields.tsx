'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Captions, ChevronDown, FileText, Globe2, ImagePlus, Link2, LockKeyhole, Plus, X } from 'lucide-react';
import { live } from '@/lib/client';
import { readCaptions, readTranscript, writeCaptions } from '@/lib/captions';
import { clock, seconds } from '@/lib/format';
import { fitImage, frames } from '@/lib/poster';
import type { MadeBy, Video, Visibility } from '@/lib/types';
import { TagField } from './fields';
import { TopicPicker } from './knowledge';

export type Details = { title: string; description: string; tags: string[]; visibility: Visibility; publish_at: string;
  topics: string[]; concepts: string[]; summary: string; summary_by: MadeBy; sources: { title: string; url: string; at: string }[] };
export const blank: Details = { title: '', description: '', tags: [], visibility: 'public', publish_at: '', topics: [], concepts: [], summary: '', summary_by: 'person', sources: [] };

function localTime(date: Date) { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }

export function detailsOf(video: Video): Details {
  return { title: video.title, description: video.description, tags: video.tags || [], visibility: video.visibility || 'public', publish_at: video.publish_at ? localTime(new Date(video.publish_at)) : '',
    topics: (video.topics || []).map(topic => topic.slug), concepts: video.concepts || [], summary: video.summary?.text || '', summary_by: video.summary?.by || 'person',
    sources: (video.sources || []).map(source => ({ title: source.title, url: source.url, at: source.at === undefined ? '' : clock(source.at) })) };
}

/** What the server gets. Topics that nobody touched stay away, so the tags go on choosing them. */
export function detailsBody(details: Details, before: Details = blank) {
  const { publish_at, topics, concepts, summary, summary_by, sources, ...rest } = details;
  const knowledge = live ? { ...(topics.join() !== before.topics.join() ? { topics } : {}), concepts, summary: summary.trim(), summary_by,
    sources: sources.filter(source => source.url.trim()).map(({ title, url, at }) => ({ title: title.trim(), url: url.trim(), ...(at.trim() ? { at: seconds(at.trim()) } : {}) })) } : {};
  return { ...rest, ...knowledge, ...(rest.visibility === 'scheduled' ? { publish_at: publish_at && new Date(publish_at).toISOString() } : {}) };
}

const choices = [
  ['public', 'Public', 'Everyone can find and watch it', Globe2], ['unlisted', 'Unlisted', 'Anyone with the link can watch', Link2],
  ['private', 'Private', 'Only you can watch', LockKeyhole], ['scheduled', 'Scheduled', 'Private until the time you choose', CalendarClock],
] as const;

export function TextFields({ value, onChange }: { value: Details; onChange: (details: Details) => void }) {
  return <>
    <label htmlFor="title">Title <span>*</span></label>
    <input id="title" required minLength={3} maxLength={120} value={value.title} onChange={event => onChange({ ...value, title: event.target.value })} placeholder="Name your video"/><small className="counter">{value.title.length}/120</small>
    <label htmlFor="description">Description</label>
    <textarea id="description" rows={6} maxLength={5000} value={value.description} onChange={event => onChange({ ...value, description: event.target.value })} placeholder="Add context and anything useful to know."/>
    {live && <p className="muted field-help">Start lines with times, such as “0:00 Intro”, to add chapters.</p>}
    {live && <><label htmlFor="tags">Tags</label><TagField id="tags" value={value.tags} onChange={tags => onChange({ ...value, tags })}/></>}
  </>;
}

export function VisibilityFields({ value, onChange }: { value: Details; onChange: (details: Details) => void }) {
  return <fieldset className="visibility"><legend>Who can watch</legend>
    {choices.map(([key, label, text, Icon]) => <label key={key} className={value.visibility === key ? 'selected' : ''}>
      <input type="radio" name="visibility" value={key} checked={value.visibility === key} onChange={() => onChange({ ...value, visibility: key, publish_at: key === 'scheduled' && !value.publish_at ? localTime(new Date(Date.now() + 86_400_000)) : value.publish_at })}/>
      <Icon size={18}/><span><strong>{label}</strong><small>{text}</small></span></label>)}
    {value.visibility === 'scheduled' && <label className="schedule">Publish on<input type="datetime-local" required value={value.publish_at} min={localTime(new Date())} onChange={event => onChange({ ...value, publish_at: event.target.value })}/></label>}
  </fieldset>;
}

/** Thumbnail choices taken from the video, or a picture from the device. */
export function ThumbnailPicker({ source, current, value, onChange, suggest = false }: {
  source: File | string | null; current?: string | null; value: Blob | null; onChange: (image: Blob | null) => void; suggest?: boolean;
}) {
  const [images, setImages] = useState<Blob[] | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const chosen = useRef(value);
  chosen.current = value;
  useEffect(() => {
    if (!source) { setImages(null); return; }
    let active = true;
    setImages(null);
    frames(source).then(result => { if (!active) return; setImages(result.images); if (suggest && !chosen.current && result.images.length) change.current(result.images[1] || result.images[0]); });
    return () => { active = false; };
  }, [source, suggest]);
  const own = value && !images?.includes(value) ? value : null;
  const shown = useMemo(() => [...own ? [own] : [], ...images || []].map(image => ({ image, url: URL.createObjectURL(image) })), [own, images]);
  useEffect(() => () => shown.forEach(item => URL.revokeObjectURL(item.url)), [shown]);
  async function pick(file?: File) {
    if (!file) return;
    setError('');
    try { onChange(await fitImage(file, 16 / 9, 1280)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'This picture could not be read.'); }
  }
  return <div className="thumb-picker"><h3>Thumbnail</h3>
    <div className="thumb-options" role="radiogroup" aria-label="Thumbnail">
      <button type="button" className="thumb-add" onClick={() => input.current?.click()}><ImagePlus size={20}/>Upload picture</button>
      {current && <button type="button" role="radio" aria-checked={!value} aria-label="Current thumbnail" onClick={() => onChange(null)}><img src={current} alt=""/></button>}
      {shown.map((item, i) => <button type="button" role="radio" key={item.url} aria-checked={value === item.image} aria-label={item.image === own ? 'Your picture' : `Frame ${i + (own ? 0 : 1)}`} onClick={() => onChange(item.image)}><img src={item.url} alt=""/></button>)}
      {source && !images && [0, 1, 2].map(i => <span className="skeleton" key={i}/>)}
    </div>
    <input ref={input} className="visually-hidden" tabIndex={-1} aria-label="Thumbnail picture" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { void pick(event.target.files?.[0]); event.target.value = ''; }}/>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}

export function CaptionsPicker({ has, value, onChange, onRemove }: { has?: boolean; value: { name: string; file: Blob } | null; onChange: (value: { name: string; file: Blob } | null) => void; onRemove?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  async function pick(file?: File) {
    if (!file) return;
    setError('');
    const cues = file.size < 1024 ** 2 ? readCaptions(await file.text()) : [];
    if (!cues.length) { setError('No captions were found. Choose a .vtt or .srt file under 1 MB.'); return; }
    onChange({ name: file.name, file: new Blob([writeCaptions(cues)], { type: 'text/vtt' }) });
  }
  return <div className="captions-picker"><h3>Captions</h3><p className="muted">{value ? value.name : has ? 'Captions are on for this video.' : 'Add a .vtt or .srt file so everyone can follow along.'}</p>
    <div className="button-row"><button type="button" className="secondary-button" onClick={() => input.current?.click()}><Captions size={17}/> {value || has ? 'Replace captions' : 'Add captions'}</button>
      {(value || (has && onRemove)) && <button type="button" className="text-button" onClick={() => value ? onChange(null) : onRemove?.()}>Remove</button>}</div>
    <input ref={input} className="visually-hidden" tabIndex={-1} aria-label="Captions file" type="file" accept=".vtt,.srt" onChange={event => { void pick(event.target.files?.[0]); event.target.value = ''; }}/>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}

export type Script = { name: string; file: Blob; by: MadeBy };

function MadeByChoice({ name, value, onChange, legend }: { name: string; value: MadeBy; onChange: (by: MadeBy) => void; legend: string }) {
  return <fieldset className="made-by"><legend>{legend}</legend>{([['person', 'A person'], ['ai', 'AI']] as const).map(([by, label]) =>
    <label key={by}><input type="radio" name={name} checked={value === by} onChange={() => onChange(by)}/> {label}</label>)}</fieldset>;
}

/** What a video teaches. Everything here is optional, so it stays closed until someone wants it. */
export function KnowledgeFields({ value, onChange, script, onScript, has, onRemoveScript }: {
  value: Details; onChange: (details: Details) => void; script: Script | null; onScript: (script: Script | null) => void; has?: { by: MadeBy } | null; onRemoveScript?: () => void;
}) {
  const filled = !!(value.topics.length || value.concepts.length || value.summary || value.sources.length || script || has);
  const [open, setOpen] = useState(filled);
  // An upload that goes on brings its details back after the first look.
  useEffect(() => { if (filled) setOpen(true); }, [filled]);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  async function pick(file?: File) {
    if (!file) return;
    setError('');
    const source = file.size <= 1024 ** 2 ? await file.text() : '';
    if (source.includes('\0') || !readTranscript(source).length) { setError('This file cannot be read. Choose a .txt, .vtt or .srt file up to 1 MB.'); return; }
    onScript({ name: file.name, file: new Blob([source], { type: 'text/plain' }), by: script?.by || has?.by || 'person' });
  }
  const setSource = (at: number, change: Partial<Details['sources'][number]>) => onChange({ ...value, sources: value.sources.map((source, i) => i === at ? { ...source, ...change } : source) });
  return <div className="more-details">
    <button type="button" className="more-toggle" aria-expanded={open} aria-controls="more-details" onClick={() => setOpen(!open)}><span><strong>More details</strong><small>Topics, summary, key concepts, sources and transcript. All optional.</small></span><ChevronDown size={20} className={open ? 'open' : ''}/></button>
    {open && <div id="more-details">
      <TopicPicker value={value.topics} onChange={topics => onChange({ ...value, topics })}/>
      <label htmlFor="summary">Summary</label>
      <textarea id="summary" rows={4} maxLength={1000} value={value.summary} onChange={event => onChange({ ...value, summary: event.target.value })} placeholder="What does someone know after this video?"/>
      {!!value.summary.trim() && <MadeByChoice name="summary-by" legend="Who wrote the summary? The page shows this." value={value.summary_by} onChange={summary_by => onChange({ ...value, summary_by })}/>}
      <label htmlFor="concepts">Key concepts</label>
      <TagField id="concepts" exact value={value.concepts} onChange={concepts => onChange({ ...value, concepts })} most={12} what="concept" placeholder="Such as recursion, base case"/>
      <h3>Sources</h3>
      {value.sources.map((source, i) => <div className="source-row" key={i} role="group" aria-label={`Source ${i + 1}`}>
        <input type="url" required pattern="https://.+" title="A link that starts with https://" aria-label="Link" placeholder="https://" maxLength={300} value={source.url} onChange={event => setSource(i, { url: event.target.value })}/>
        <input aria-label="Name" placeholder="Name (optional)" maxLength={120} value={source.title} onChange={event => setSource(i, { title: event.target.value })}/>
        <input aria-label="Time in the video" placeholder="1:05" pattern="(\d{1,2}:)?\d{1,3}:\d{2}" title="Minutes and seconds, such as 1:05" maxLength={8} value={source.at} onChange={event => setSource(i, { at: event.target.value })}/>
        <button type="button" className="icon-button" aria-label={`Remove source ${i + 1}`} onClick={() => onChange({ ...value, sources: value.sources.filter((_, at) => at !== i) })}><X size={18}/></button></div>)}
      <button type="button" className="secondary-button" disabled={value.sources.length >= 20} onClick={() => onChange({ ...value, sources: [...value.sources, { title: '', url: '', at: '' }] })}><Plus size={17}/> Add source</button>
      <h3>Transcript</h3><p className="muted">{script ? script.name : has ? 'This video has a transcript.' : 'Add a .txt, .vtt or .srt file. Search and AI agents can then find what is said.'}</p>
      <div className="button-row"><button type="button" className="secondary-button" onClick={() => input.current?.click()}><FileText size={17}/> {script || has ? 'Replace transcript' : 'Add transcript'}</button>
        {(script || (has && onRemoveScript)) && <button type="button" className="text-button" onClick={() => script ? onScript(null) : onRemoveScript?.()}>Remove</button>}</div>
      <input ref={input} className="visually-hidden" tabIndex={-1} aria-label="Transcript file" type="file" accept=".txt,.vtt,.srt" onChange={event => { void pick(event.target.files?.[0]); event.target.value = ''; }}/>
      {script && <MadeByChoice name="transcript-by" legend="Who made the transcript? The page shows this." value={script.by} onChange={by => onScript({ ...script, by })}/>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>}
  </div>;
}
