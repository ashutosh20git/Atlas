'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Captions, Globe2, ImagePlus, Link2, LockKeyhole, X } from 'lucide-react';
import { live } from '@/lib/client';
import { readCaptions, writeCaptions } from '@/lib/captions';
import { fitImage, frames } from '@/lib/poster';
import type { Video, Visibility } from '@/lib/types';

export type Details = { title: string; description: string; tags: string[]; visibility: Visibility; publish_at: string };
export const blank: Details = { title: '', description: '', tags: [], visibility: 'public', publish_at: '' };

function localTime(date: Date) { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }

export function detailsOf(video: Video): Details {
  return { title: video.title, description: video.description, tags: video.tags || [], visibility: video.visibility || 'public', publish_at: video.publish_at ? localTime(new Date(video.publish_at)) : '' };
}

export function detailsBody(details: Details) {
  const { publish_at, ...rest } = details;
  return { ...rest, ...(rest.visibility === 'scheduled' ? { publish_at: publish_at && new Date(publish_at).toISOString() } : {}) };
}

function Tags({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState('');
  function add(source: string) {
    const added = source.split(',').map(tag => tag.trim().replace(/^#+/, '').toLowerCase().slice(0, 30)).filter(Boolean);
    if (added.length) onChange([...new Set([...value, ...added])].slice(0, 15));
    setText('');
  }
  return <div className="tag-input">{value.map(tag => <span key={tag}>{tag}<button type="button" aria-label={`Remove tag ${tag}`} onClick={() => onChange(value.filter(item => item !== tag))}><X size={13}/></button></span>)}
    <input id="tags" value={text} placeholder={value.length ? '' : 'Add tags, separated by commas'} onChange={event => { if (event.target.value.includes(',')) add(event.target.value); else setText(event.target.value); }}
      onKeyDown={event => { if (event.key === 'Enter' && text.trim()) { event.preventDefault(); add(text); } if (event.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1)); }} onBlur={() => add(text)}/></div>;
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
    {live && <><label htmlFor="tags">Tags</label><Tags value={value.tags} onChange={tags => onChange({ ...value, tags })}/></>}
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
  useEffect(() => {
    if (!source) { setImages(null); return; }
    let active = true;
    setImages(null);
    frames(source).then(result => { if (!active) return; setImages(result.images); if (suggest && result.images.length) change.current(result.images[1] || result.images[0]); });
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
