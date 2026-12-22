'use client';

import { useState } from 'react';
import { ArrowBigDown, ArrowBigUp } from 'lucide-react';
import { api } from '@/lib/client';

export function AssignmentVote({ id, upvotes, downvotes, initialVote = 0 }: { id: string; upvotes: number; downvotes: number; initialVote?: -1 | 0 | 1 }) {
  const [up, setUp] = useState(upvotes || 0);
  const [down, setDown] = useState(downvotes || 0);
  const [vote, setVote] = useState(initialVote);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function cast(next: -1 | 1) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await api(`/api/assignments/${id}/vote`, { method: 'PUT', body: JSON.stringify({ value: vote === next ? 0 : next }) });
      setUp(result.upvote_count); setDown(result.downvote_count); setVote(result.my_vote);
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not save vote'); }
    finally { setBusy(false); }
  }
  return <div className="assignment-vote-wrap"><div className="assignment-votes" aria-label={`${up} upvotes, ${down} downvotes`}>
    <button type="button" className={vote === 1 ? 'selected' : ''} aria-label="Upvote assignment" aria-pressed={vote === 1} disabled={busy} onClick={() => void cast(1)}><ArrowBigUp size={20}/><span>{up}</span></button>
    <button type="button" className={vote === -1 ? 'selected' : ''} aria-label="Downvote assignment" aria-pressed={vote === -1} disabled={busy} onClick={() => void cast(-1)}><ArrowBigDown size={20}/><span>{down}</span></button>
  </div>{message && <small className="vote-error" role="alert">{message}</small>}</div>;
}
