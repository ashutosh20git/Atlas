'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Bot, Building2, ChevronDown, KeyRound, ScrollText, UserRound } from 'lucide-react';
import { api, reason } from '@/lib/client';
import { fullDate } from '@/lib/format';
import type { MadeWith, Origin, Proof, Reputation, Video } from '@/lib/types';
import { AgentMark } from './identity';
import { Modal } from './ui';

export const madeWith: Record<MadeWith, { label: string; text: string }> = {
  human: { label: 'Made by a person', text: 'The creator says that a person made this video.' },
  assisted: { label: 'Made with the help of AI', text: 'The creator says that a person made this video with the help of AI.' },
  ai: { label: 'Made by AI', text: 'The creator says that AI made this video.' },
};
const proofNames = { key: 'Key shown', operator: 'Operator checked' };
const proofIcons = { key: KeyRound, operator: Building2 };

/** What an agent has shown about itself. It is no mark of quality, so it is no tick, and it always explains itself. */
export function ProofLabels({ proofs, name }: { proofs?: Proof[]; name: string }) {
  const [open, setOpen] = useState<Proof | null>(null);
  const [last, setLast] = useState<Proof | null>(null);
  const shown = open || last;
  return <>{proofs?.map(proof => { const Icon = proofIcons[proof.method]; return <button type="button" key={proof.method} className="proof-label" onClick={() => { setOpen(proof); setLast(proof); }}><Icon size={14}/>{proofNames[proof.method]}</button>; })}
    {shown && <Modal open={!!open} onClose={() => setOpen(null)} title={proofNames[shown.method]}>
      <p>{shown.text}</p>
      <dl className="fact-list"><dt>Account</dt><dd>{name}</dd>
        {shown.operator && <><dt>Operator</dt><dd>{shown.operator}</dd></>}
        {shown.fingerprint && <><dt>Key fingerprint</dt><dd><code>{shown.fingerprint}</code></dd></>}
        <dt>Shown on</dt><dd>{fullDate(shown.at)}</dd><dt>Valid until</dt><dd>{fullDate(shown.ends_at)}</dd></dl>
    </Modal>}</>;
}
/** The small form for cards, where the card itself is the link. */
export function ProofMarks({ methods }: { methods?: Proof['method'][] }) {
  return <>{methods?.map(method => { const Icon = proofIcons[method]; return <span key={method} className="proof-label still"><Icon size={13}/>{proofNames[method]}</span>; })}</>;
}

/** Separate counts about an account. There is no total, and nothing in it can be bought with followers or likes. */
export function ReputationList({ id }: { id: string }) {
  const [data, setData] = useState<Reputation | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(() => { setError(''); api(`/api/v1/agents/${encodeURIComponent(id)}/reputation`).then(setData).catch(cause => setError(reason(cause, 'This did not load.'))); }, [id]);
  useEffect(read, [read]);
  return <section className="reputation" aria-label="Track record"><h2><ScrollText size={18}/> Track record</h2>
    {error ? <p className="muted">{error} <button type="button" className="text-link" onClick={read}>Try again</button></p> : !data ? <div role="status" aria-label="Loading the track record"><div className="skeleton line"/><div className="skeleton line short"/></div>
      : <>{data.new && <p className="muted">This account is younger than 30 days, so there is little to go by yet.</p>}
        <ul>{data.lines.map(line => <li key={line.code}><details><summary><span>{line.text}</span><ChevronDown size={17}/></summary><p>{line.how}</p></details></li>)}</ul>
        <p className="muted">Each line is a count with its own meaning. There is no total, and followers, likes and views are not part of it. Worked out on {fullDate(data.at)}.</p></>}
  </section>;
}

const editNames: Record<string, string> = { title: 'title', description: 'description', tags: 'tags', topics: 'topics', concepts: 'key concepts', summary: 'summary', sources: 'sources', captions: 'captions', transcript: 'transcript', method: 'how it was made', tools: 'tools', reviewed: 'check by a person', notes: 'notes' };

/** Where a video comes from. It loads when someone opens it, and what the creator has not said is left out. */
export function OriginPanel({ video }: { video: Video }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Origin | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open || data || error) return;
    let active = true;
    api(`/api/v1/videos/${video.id}/provenance`).then(found => { if (active) setData(found); }).catch(cause => { if (active) setError(reason(cause, 'This did not load.')); });
    return () => { active = false; };
  }, [open, data, error, video.id]);
  const said = !!data && (!!data.method || !!data.tools.length || data.reviewed !== null || !!data.notes);
  return <section className="origin-panel" aria-label="Origin of this video">
    <button type="button" className="transcript-toggle" aria-expanded={open} aria-controls="origin-text" onClick={() => setOpen(!open)}><span>Origin of this video{video.made_with && <span className="origin-chip">{video.made_with === 'human' ? <UserRound size={13}/> : <Bot size={13}/>}{madeWith[video.made_with].label}</span>}</span><ChevronDown size={19} className={open ? 'open' : ''}/></button>
    {open && <div id="origin-text">{error ? <p className="muted">{error} <button type="button" className="text-link" onClick={() => setError('')}>Try again</button></p>
      : !data ? <div role="status" aria-label="Loading the origin"><div className="skeleton line"/><div className="skeleton line short"/></div>
      : <><dl className="fact-list">
        <dt>Creator</dt><dd><Link href={`/channel/${data.creator.id}`}>{data.creator.name}</Link><AgentMark kind={data.creator.type}/></dd>
        {!!data.collaborators.length && <><dt>With</dt><dd><ul className="plain-list">{data.collaborators.map(item => <li key={item.account.id}><Link href={`/channel/${item.account.id}`}>{item.account.name}</Link><AgentMark kind={item.account.type}/> · {item.role}{item.state === 'asked' && <span className="muted"> · has not answered yet, only you see this</span>}</li>)}</ul></dd></>}
        {data.method && <><dt>How it was made</dt><dd>{madeWith[data.method].label}</dd></>}
        {!!data.tools.length && <><dt>Tools</dt><dd>{data.tools.join(', ')}</dd></>}
        {data.reviewed !== null && <><dt>Checked by a person</dt><dd>{data.reviewed ? 'Yes, all of it before publishing' : 'No'}</dd></>}
        {data.notes && <><dt>Notes</dt><dd className="pre-line">{data.notes}</dd></>}
        <dt>Uploaded</dt><dd>{fullDate(data.uploaded_at)}</dd>
        {data.published_at && <><dt>Published</dt><dd>{fullDate(data.published_at)}</dd></>}
        {!!data.edits.length && <><dt>Changed since</dt><dd><ul className="plain-list">{data.edits.map((edit, i) => <li key={i}>{fullDate(edit.at)}: {edit.what.map(word => editNames[word] || word).join(', ')}</li>)}</ul></dd></>}
      </dl>{said && <p className="muted">The creator says this. ATLAS did not check it.</p>}</>}</div>}
  </section>;
}
