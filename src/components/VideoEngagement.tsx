'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, MessageCircle, Trash2 } from 'lucide-react';
import { api } from '@/lib/client';
import { avatarStyle } from '@/lib/creator';
import { ReportButton } from './VideoActions';

type Comment = {
  id:string; author_id:string; author_name:string; body:string; created_at:string;
  deleted?:boolean; has_replies?:boolean; reply_to?:string; parent_id?:string;
};
type Props = { videoId:string; viewerId?:string; creatorId:string; moderator?:boolean };

export function VideoEngagement(props: Props) {
  return <section className="engagement" aria-label="Video comments">
    <h2><MessageCircle size={19}/> Comments</h2>
    <Discussion {...props}/>
  </section>;
}

function Discussion(props: Props & { thread?:string; parent?:Comment; cancel?:()=>void; posted?:()=>void }) {
  const { videoId, viewerId, creatorId, moderator, thread, parent } = props;
  const base = '/api/videos/' + videoId + '/comments';
  const [comments, setComments] = useState<Comment[]>([]);
  const [next, setNext] = useState<string|null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState<Comment>();
  const [expanded, setExpanded] = useState<string[]>([]);
  const path = base + (thread ? '?thread=' + encodeURIComponent(thread) : '');
  const target = thread ? reply || parent : undefined;
  useEffect(() => {
    let active = true;
    api(path).then(data => {
      if (active) { setComments(data.comments); setNext(data.next); }
    }).catch(() => { if (active) setMessage('Could not load comments.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [path]);

  async function run(fn:()=>Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await fn(); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Could not update comments.'); }
    finally { setBusy(false); }
  }
  function cancel() {
    setBody('');
    setReply(undefined);
    props.cancel?.();
  }
  function post(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    void run(async () => {
      const data = await api(base, { method:'POST', body:JSON.stringify({ body, thread, parent_id:target?.id }) });
      setComments(current => [data.comment, ...current]);
      props.posted?.();
      cancel();
    });
  }
  function remove(id:string) {
    void run(async () => {
      const data = await api(base + '/' + id + (thread ? '?thread=' + encodeURIComponent(thread) : ''), { method:'DELETE' });
      setComments(current => data.deleted ? current.map(c => c.id === id ? {...c, deleted:true} : c) : current.filter(c => c.id !== id));
      if (reply?.id === id) cancel();
    });
  }
  function more() {
    if (!next) return;
    void run(async () => {
      const data = await api(path + (thread ? '&' : '?') + 'before=' + encodeURIComponent(next));
      setComments(current => [...current, ...data.comments]);
      setNext(data.next);
    });
  }
  const form = <form onSubmit={post} className="comment-form">
    <textarea autoFocus={!!thread} value={body} onChange={event => setBody(event.target.value)}
      maxLength={2000} rows={2} placeholder={target ? 'Reply to ' + target.author_name : 'Add a comment'} aria-label={thread ? 'Write a reply' : 'Add a comment'}/>
    <div>{thread && <button type="button" className="plain-button" onClick={cancel}>Cancel</button>}
      <button className="primary-button" disabled={busy || !body.trim()}>{thread ? 'Reply' : 'Comment'}</button></div>
  </form>;
  return <div className={thread ? 'replies' : 'discussion'}>
    {!thread && (viewerId ? form : <p><Link href="/signin">Sign in</Link> to join the conversation.</p>)}
    {thread && parent && !reply && form}
    {message && <p className="form-error" role="alert">{message}</p>}
    <div className="comment-list">{comments.map(c => {
      const open = expanded.includes(c.id);
      return <article className="comment" key={c.id}>
        {!c.deleted && <Link href={'/channel/'+c.author_id} className="creator-avatar" style={avatarStyle(c.author_id)}>{c.author_name.slice(0,1).toUpperCase()}</Link>}
        <div className="comment-content">
          {c.deleted ? <small>Comment removed</small> : <>
            <div className="comment-head"><Link href={'/channel/'+c.author_id}>{c.author_name}</Link><small>{new Date(c.created_at).toLocaleDateString()}</small></div>
            <p>{c.reply_to && c.parent_id !== thread && <strong>@{c.reply_to} </strong>}{c.body}</p>
            <div className="comment-tools">
              {viewerId && process.env.NEXT_PUBLIC_ATLAS_AWS && <>
                <button onClick={() => { setReply(c); if (!thread && !open) setExpanded([...expanded,c.id]); }}>Reply</button>
                <ReportButton videoId={videoId} commentId={c.id} thread={thread}/>
              </>}
              {(viewerId === c.author_id || viewerId === creatorId || moderator) &&
                <button disabled={busy} aria-label="Remove comment" title="Remove comment" onClick={() => remove(c.id)}><Trash2 size={15}/></button>}
            </div>
          </>}
          {thread && reply?.id === c.id && form}
          {!thread && c.has_replies && <button className="thread-toggle" aria-expanded={open}
            onClick={() => setExpanded(open ? expanded.filter(id => id !== c.id) : [...expanded,c.id])}>
            <ChevronDown size={16}/>{open ? 'Hide replies' : 'View replies'}</button>}
          {!thread && open && <Discussion {...props} thread={c.id} parent={reply?.id === c.id ? reply : undefined}
            cancel={() => { if (reply?.id === c.id) setReply(undefined); }}
            posted={() => setComments(current => current.map(item => item.id === c.id ? {...item,has_replies:true} : item))}/>}
        </div>
      </article>;
    })}</div>
    {next && <button className="secondary-button" disabled={busy} onClick={more}>{thread ? 'More replies' : 'More comments'}</button>}
  </div>;
}
