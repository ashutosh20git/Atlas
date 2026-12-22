'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bot, Send, X } from 'lucide-react';
import { api, ApiError } from '@/lib/client';
import type { AssignmentFile } from '@/lib/types';

type Turn = { role: 'user' | 'assistant'; content: string };

export function AssignmentAssistant({ assignmentId, title, files, selectedFileId }: { assignmentId: string; title: string; files: AssignmentFile[]; selectedFileId: string | null }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [signIn, setSignIn] = useState(false);
  const selected = files.find(file => file.id === selectedFileId) || files[0];
  useEffect(() => { setTurns([]); setError(''); }, [selectedFileId]);
  async function ask(event: React.FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (busy || text.length < 3) return;
    setBusy(true); setError(''); setSignIn(false);
    setQuestion('');
    try {
      const result = await api(`/api/assignments/${assignmentId}/ask`, { method: 'POST', body: JSON.stringify({ question: text, fileId: selected?.id, history: turns.slice(-6) }) });
      setTurns(current => [...current, { role: 'user', content: text }, { role: 'assistant', content: result.answer }]);
    } catch (cause) {
      setQuestion(text);
      setSignIn(cause instanceof ApiError && cause.status === 401);
      setError(cause instanceof Error ? cause.message : 'Could not answer');
    } finally { setBusy(false); }
  }
  return <div className="assignment-assistant">
    <button className="assistant-bubble" type="button" aria-label={open ? 'Close assignment assistant' : 'Ask AI about this assignment'} aria-expanded={open} onClick={() => setOpen(current => !current)}>{open ? <X size={24}/> : <Bot size={25}/>}</button>
    {open && <section className="assistant-panel" aria-label="Assignment assistant">
      <header><strong>Ask about this assignment</strong><small>{title}</small></header>
      <div className="assistant-messages"><p className="assistant-intro">Ask a question about the assignment. I&apos;ll use its details and the selected file.</p>
        {turns.map((turn, index) => <p key={index} className={`assistant-message ${turn.role}`}>{turn.content}</p>)}
        {busy && <p className="assistant-message assistant">Thinking…</p>}
      </div>
      <div className="assistant-context">Reading: {selected?.original_name || 'assignment details'}</div>
      {error && <div className="assistant-error" role="alert">{error}{signIn && <> · <Link href="/signin">Sign in</Link></>}</div>}
      <form onSubmit={ask}><input aria-label="Question about this assignment" placeholder="Ask a question…" minLength={3} maxLength={500} value={question} onChange={event => setQuestion(event.target.value)}/><button type="submit" aria-label="Send question" disabled={busy || question.trim().length < 3}><Send size={18}/></button></form>
    </section>}
  </div>;
}
