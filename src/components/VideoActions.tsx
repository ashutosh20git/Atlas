'use client';
import { useEffect, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, Ellipsis, Flag, Forward, ThumbsDown, ThumbsUp } from 'lucide-react';
import { api } from '@/lib/client';

export function ReportButton({ videoId, commentId, thread }: { videoId:string; commentId?:string; thread?:string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = commentId ? 'Report comment' : 'Report video';
  return <>
    <button title={title} aria-label={title} disabled={sent} onClick={() => dialog.current?.showModal()}>
      <Flag size={17} fill={sent ? 'currentColor' : 'none'}/>{sent ? 'Reported' : !commentId && 'Report'}
    </button>
    <dialog ref={dialog} className="rules-dialog report-dialog" aria-label={title}>
      <form onSubmit={async event => {
        event.preventDefault();
        const reason = new FormData(event.currentTarget).get('reason');
        setBusy(true);
        try {
          await api('/api/videos/' + videoId + '/report', { method:'POST', body:JSON.stringify({ reason, comment_id:commentId, thread }) });
          setSent(true);
          dialog.current?.close();
        } catch (err) { setError(err instanceof Error ? err.message : 'Report failed'); }
        finally { setBusy(false); }
      }}>
        <h2>{title}</h2>
        <label>What should the moderator review?<textarea required name="reason" maxLength={300} rows={3}/></label>
        {error && <p role="alert">{error}</p>}
        <div className="rules-actions"><button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary-button" disabled={busy}>Send report</button></div>
      </form>
    </dialog>
  </>;
}

type Vote = 'like' | 'dislike';
type Votes = { count:number; dislikes:number; vote:Vote|null };
export function VideoActions({ videoId, viewerId }: { videoId:string; viewerId?:string }) {
  const base = '/api/videos/' + videoId;
  const [votes, setVotes] = useState<Votes>({ count:0, dislikes:0, vote:null });
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let active = true;
    Promise.all([api(base+'/likes'), process.env.NEXT_PUBLIC_ATLAS_AWS ? api(base+'/saved') : null])
      .then(([data, bookmark]) => {
        if (active) {
          setVotes({ ...data, vote:data.vote ?? (data.liked ? 'like' : null) });
          setSaved(!!bookmark?.saved);
        }
      }).catch(() => { if (active) setMessage('Could not load video actions.'); })
      .finally(() => { if (active) setBusy(false); });
    function close(event: PointerEvent) {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    }
    document.addEventListener('pointerdown', close);
    return () => { active = false; document.removeEventListener('pointerdown', close); };
  }, [base]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3500);
    return () => clearTimeout(timer);
  }, [message]);

  async function change(action: Vote | 'save') {
    if (!viewerId) { location.assign('/signin'); return; }
    setBusy(true);
    setMessage('');
    try {
      if (action === 'save') {
        const result = await api(base+'/saved', { method:saved ? 'DELETE' : 'POST' });
        setSaved(result.saved);
        setMessage(result.saved ? 'Saved to your library' : 'Removed from saved videos');
        menu.current!.open = false;
      } else {
        const remove = votes.vote === action;
        const result = await api(base+'/likes', { method:remove ? 'DELETE' : 'POST', body:JSON.stringify({vote:action}) });
        setVotes({ count:result.count ?? votes.count + (remove ? -1 : 1), dislikes:result.dislikes, vote:remove ? null : action });
      }
    } catch (err) { setMessage(err instanceof Error ? err.message : 'Update failed'); }
    finally { setBusy(false); }
  }
  async function share() {
    try {
      if (navigator.share) await navigator.share({url:location.href});
      else { await navigator.clipboard.writeText(location.href); setMessage('Link copied'); }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) setMessage('Could not share. Copy the link from your address bar.');
    }
  }
  return <div className="video-actions">
    <div className="votes">
      <button aria-label="Like" title="Like" aria-pressed={votes.vote === 'like'} disabled={busy} onClick={() => change('like')}><ThumbsUp/>{votes.count.toLocaleString()}</button>
      {process.env.NEXT_PUBLIC_ATLAS_AWS && <button aria-label="Dislike" title="Dislike" aria-pressed={votes.vote === 'dislike'} disabled={busy} onClick={() => change('dislike')}><ThumbsDown/>{votes.dislikes}</button>}
    </div>
    <button title="Share" aria-label="Share" onClick={share}><Forward/></button>
    {process.env.NEXT_PUBLIC_ATLAS_AWS && <details ref={menu} onKeyDown={e => { if (e.key === 'Escape' && !e.currentTarget.querySelector('dialog[open]')) e.currentTarget.open = false; }}>
      <summary aria-label="More video actions" title="More"><Ellipsis/></summary>
      <div className="action-popup">
        <button disabled={busy} onClick={() => change('save')}>{saved ? <BookmarkCheck/> : <Bookmark/>}{saved ? 'Remove from saved' : 'Save'}</button>
        {viewerId ? <ReportButton videoId={videoId}/> : <button onClick={() => location.assign('/signin')}><Flag/>Report</button>}
      </div>
    </details>}
    {message && <small role="status" onClick={() => setMessage('')}>{message}</small>}
  </div>;
}
