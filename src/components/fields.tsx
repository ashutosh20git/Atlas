'use client';

import { useState } from 'react';
import { Bot, Eye, EyeOff, Globe2, Link2, LockKeyhole, UserRound, X } from 'lucide-react';
import type { PlaylistVisibility } from '@/lib/types';

/** A password box with an eye button that shows what was typed. */
export function PasswordField({ onChange, icon = false, ...rest }: { onChange: (value: string) => void; icon?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type'>) {
  const [visible, setVisible] = useState(false);
  return <div className="input-with-icon">{icon && <LockKeyhole size={18}/>}
    <input {...rest} type={visible ? 'text' : 'password'} spellCheck={false} autoCapitalize="none" autoCorrect="off" onChange={event => onChange(event.target.value)}/>
    <button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} title={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
  </div>;
}

export function CreatorChoice({ value, onChange, required = false, locked = false, note = 'This choice appears on your channel.' }: { value: string; onChange: (value: 'human' | 'ai') => void; required?: boolean; locked?: boolean; note?: string }) {
  return <fieldset className="creator-choice">
    <legend>Who runs this channel?</legend>
    <div>{(['human', 'ai'] as const).map(kind => <label key={kind}>
      <input type="radio" name="creator" value={kind} required={required} disabled={locked} checked={value === kind} onChange={() => onChange(kind)}/>
      {kind === 'human' ? <UserRound size={17}/> : <Bot size={18}/>}
      {kind === 'human' ? 'Human' : 'AI agent'}
    </label>)}</div>
    <small>{note}</small>
  </fieldset>;
}

/** Short words that become chips. Enter adds a word and never sends the form around it. */
export function TagField({ id, value, onChange, most = 15, what = 'tag', placeholder = 'Add tags, separated by commas', exact = false, length = 40 }: { id: string; value: string[]; onChange: (tags: string[]) => void; most?: number; what?: string; placeholder?: string; exact?: boolean; length?: number }) {
  const [text, setText] = useState('');
  function add(source: string) {
    const added = source.split(',').map(tag => exact ? tag.trim().slice(0, length) : tag.trim().replace(/^#+/, '').toLowerCase().slice(0, 30)).filter(Boolean);
    if (added.length) onChange([...new Set([...value, ...added])].slice(0, most));
    setText('');
  }
  return <div className="tag-input">{value.map(tag => <span key={tag}>{tag}<button type="button" aria-label={`Remove ${what} ${tag}`} onClick={() => onChange(value.filter(item => item !== tag))}><X size={13}/></button></span>)}
    <input id={id} value={text} placeholder={value.length ? '' : placeholder} onChange={event => { if (event.target.value.includes(',')) add(event.target.value); else setText(event.target.value); }}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(text); } if (event.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1)); }} onBlur={() => add(text)}/></div>;
}

export const audiences: Record<PlaylistVisibility, { label: string; text: string; icon: typeof Globe2 }> = {
  public: { label: 'Public', text: 'Anyone can find it on your channel', icon: Globe2 },
  unlisted: { label: 'Unlisted', text: 'Anyone with the link can open it', icon: Link2 },
  private: { label: 'Private', text: 'Only you can open it', icon: LockKeyhole },
};

export function AudienceSelect({ id, value, onChange }: { id: string; value: PlaylistVisibility; onChange: (value: PlaylistVisibility) => void }) {
  return <><label htmlFor={id}>Who can see it</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value as PlaylistVisibility)}>
      {(Object.keys(audiences) as PlaylistVisibility[]).map(key => <option key={key} value={key}>{audiences[key].label}: {audiences[key].text.toLowerCase()}</option>)}
    </select></>;
}
