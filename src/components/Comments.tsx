'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Ban, ChevronDown, Flag, MoreVertical, Pencil, Pin, PinOff, ThumbsUp, Trash2, VolumeX } from 'lucide-react';
import { api, live, reason, send } from '@/lib/client';
import { ago, compact, count as amount, fullDate } from '@/lib/format';
import { Clamp, RichText } from './Description';
import { useBarrier, type Barrier } from './identity';
import { SignInLink, useShell } from './shell-context';
import { Avatar, Popover } from './ui';

type Comment = {
  id: string; author_id: string; author_name: string; body: string; created_at: string;
  author_avatar?: string | null; author_gone?: boolean; likes?: number; liked?: boolean; replies?: number; pinned?: boolean; edited_at?: string; fresh?: boolean; named?: string[]; muted?: boolean;
};

function Writer({ placeholder, action, initial = '', autoFocus, avatar, onSend, onCancel }: {
  placeholder: string; action: string; initial?: string; autoFocus?: boolean; avatar?: React.ReactNode; onSend: (body: string) => Promise<void>; onCancel?: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [open, setOpen] = useState(!!autoFocus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const element = field.current!;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [body]);
  useEffect(() => { if (autoFocus) { field.current?.focus(); field.current?.setSelectionRange(initial.length, initial.length); } }, [autoFocus, initial]);
  function cancel() { setBody(initial); setOpen(false); setError(''); field.current?.blur(); onCancel?.(); }
  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true); setError('');
    try { await onSend(body.trim()); setBody(''); setOpen(false); }
    catch (cause) { setError(reason(cause, 'Your comment was not posted. Try again.')); }
    finally { setBusy(false); }
  }
  return <form className="comment-form" onSubmit={submit}>
    {avatar}
    <div><textarea ref={field} rows={1} value={body} maxLength={2000} placeholder={placeholder} aria-label={placeholder} onFocus={() => setOpen(true)} onChange={event => setBody(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void submit(); if (event.key === 'Escape') { event.stopPropagation(); cancel(); } }}/>
      {error && <p className="form-error" role="alert">{error}</p>}
      {open && <div className="comment-actions">{body.length > 1800 && <small>{2000 - body.length} left</small>}<button type="button" className="text-button" onClick={cancel}>Cancel</button><button className="primary-button" disabled={busy || !body.trim()}>{busy ? 'Saving…' : action}</button></div>}
    </div>
  </form>;
}

export function Comments({ videoId, creatorId, onTime }: { videoId: string; creatorId: string; onTime: (at: number) => void }) {
  const { profile, toast, signedIn, report } = useShell();
  const [list, setList] = useState<Comment[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [threads, setThreads] = useState<Record<string, Comment[] | undefined>>({});
  const [replying, setReplying] = useState('');
  const [editing, setEditing] = useState('');
  const [leaving, setLeaving] = useState<string[]>([]);
  const [shown, setShown] = useState<string[]>([]);
  const barrier = useBarrier();
  const path = `/api/videos/${videoId}/comments`;
  // Removed comments wait here until Undo is no longer offered.
  const pending = useRef(new Map<string, { timer: number; run: (keepalive?: boolean) => void }>());

  const read = useCallback(async (order: string) => {
    setFailed(false);
    try {
      const data = await api(`${path}${order === 'top' ? '?sort=top' : ''}`);
      setList(data.comments); setNext(data.next); setTotal(data.count ?? null); setThreads({});
    } catch { setFailed(true); }
  }, [path]);
  useEffect(() => { setList(null); void read(sort); }, [read, sort, profile?.id]);
  useEffect(() => {
    const waiting = pending.current;
    const flush = () => { waiting.forEach(item => { window.clearTimeout(item.timer); item.run(true); }); waiting.clear(); };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);

  function change(id: string, parent: string | undefined, edit: (comment: Comment) => Comment) {
    const apply = (all?: Comment[] | null) => all?.map(item => item.id === id ? edit(item) : item);
    if (parent) setThreads(now => ({ ...now, [parent]: apply(now[parent]) }));
    else setList(now => apply(now) ?? null);
  }
  async function post(body: string, parent?: string) {
    const { comment } = await send(path, 'POST', { body, parent });
    const added = { ...comment, fresh: true };
    if (parent) {
      setThreads(now => ({ ...now, [parent]: [...now[parent] || [], added] }));
      change(parent, undefined, item => ({ ...item, replies: (item.replies || 0) + 1 }));
      setReplying('');
    } else setList(now => { const at = now?.[0]?.pinned ? 1 : 0; return now ? [...now.slice(0, at), added, ...now.slice(at)] : [added]; });
    setTotal(now => now === null ? null : now + 1);
  }
  async function openThread(id: string) {
    if (threads[id]) { setThreads(now => ({ ...now, [id]: undefined })); return; }
    try { const data = await api(`${path}?parent=${id}`); setThreads(now => ({ ...now, [id]: data.comments })); }
    catch { toast('Replies did not load. Try again.'); }
  }
  async function like(comment: Comment, parent?: string) {
    if (!signedIn('Sign in to like comments.')) return;
    const flip = (item: Comment) => ({ ...item, liked: !item.liked, likes: Math.max(0, (item.likes || 0) + (item.liked ? -1 : 1)) });
    change(comment.id, parent, flip);
    try { await send(`${path}/${comment.id}/like${parent ? `?parent=${parent}` : ''}`, comment.liked ? 'DELETE' : 'POST'); }
    catch (cause) { change(comment.id, parent, flip); toast(reason(cause, 'Your like was not saved.')); }
  }
  async function pin(comment: Comment) {
    try {
      await send(`${path}/${comment.id}/pin`, comment.pinned ? 'DELETE' : 'POST');
      toast(comment.pinned ? 'Comment unpinned' : 'Comment pinned');
      await read(sort);
    } catch (cause) { toast(reason(cause, 'Could not pin this comment.')); }
  }
  function remove(comment: Comment, parent?: string) {
    const gone = 1 + (parent ? 0 : comment.replies || 0);
    setLeaving(now => [...now, comment.id]);
    setTotal(now => now === null ? null : Math.max(0, now - gone));
    const back = () => { setLeaving(now => now.filter(id => id !== comment.id)); setTotal(now => now === null ? null : now + gone); };
    const run = (keepalive = false) => {
      pending.current.delete(comment.id);
      api(`${path}/${comment.id}${parent ? `?parent=${parent}` : ''}`, { method: 'DELETE', keepalive })
        .then(() => {
          if (keepalive) return;
          if (parent) { setThreads(now => ({ ...now, [parent]: now[parent]?.filter(item => item.id !== comment.id) })); change(parent, undefined, item => ({ ...item, replies: Math.max(0, (item.replies || 0) - 1) })); }
          else setList(now => now?.filter(item => item.id !== comment.id) ?? null);
        })
        .catch(cause => { back(); toast(reason(cause, 'The comment was not deleted. Try again.')); });
    };
    pending.current.set(comment.id, { timer: window.setTimeout(run, 6000), run });
    toast({ text: 'Comment deleted', action: 'Undo', run: () => { window.clearTimeout(pending.current.get(comment.id)?.timer); if (pending.current.delete(comment.id)) back(); } });
  }
  async function more() {
    if (!next) return;
    setLoadingMore(true);
    try {
      const data = await api(`${path}?${sort === 'top' ? 'sort=top&' : ''}before=${encodeURIComponent(next)}`);
      setList(now => { const known = new Set(now?.map(item => item.id)); return [...now || [], ...data.comments.filter((item: Comment) => !known.has(item.id))]; });
      setNext(data.next);
    } catch { toast('Could not load more comments.'); }
    finally { setLoadingMore(false); }
  }

  function bar(comment: Comment, kind: Barrier) {
    void barrier(comment.author_id, comment.author_name, kind, now => {
      const mark = (all?: Comment[] | null) => all?.map(item => item.author_id === comment.author_id ? { ...item, muted: !!now } : item);
      setShown([]); setList(all => mark(all) ?? null); setThreads(all => Object.fromEntries(Object.entries(all).map(([id, replies]) => [id, mark(replies)])));
    });
  }
  function row(comment: Comment, parent?: string) {
    if (comment.muted && !shown.includes(comment.id)) return <article className="comment folded" key={comment.id}><p className="muted">A comment from an account you blocked or muted. <button type="button" className="text-link" onClick={() => setShown(now => [...now, comment.id])}>Show</button></p></article>;
    const own = profile?.id === comment.author_id;
    const owner = profile?.id === creatorId;
    const canDelete = own || owner || profile?.role === 'maintainer' || profile?.staff === 'moderator' || profile?.staff === 'admin';
    const link = `/channel/${comment.author_id}`;
    return <article className={`comment ${comment.fresh ? 'fresh' : ''} ${leaving.includes(comment.id) ? 'leaving' : ''}`} key={comment.id} aria-hidden={leaving.includes(comment.id) || undefined}><div className="comment-inner">
      {comment.author_gone ? <Avatar accountId={comment.author_id} name={comment.author_name} size={parent ? 26 : 38}/> : <Link href={link} aria-label={comment.author_name}><Avatar accountId={comment.author_id} name={comment.author_name} src={comment.author_avatar} size={parent ? 26 : 38}/></Link>}
      <div className="comment-main">
        {comment.pinned && <div className="pinned"><Pin size={13}/> Pinned by the creator</div>}
        <div className="comment-head">{comment.author_gone ? <strong>{comment.author_name}</strong> : <Link href={link} className={comment.author_id === creatorId ? 'creator-badge' : ''}>{comment.author_name}{comment.author_id === creatorId && <span className="visually-hidden"> (creator)</span>}</Link>}<small title={fullDate(comment.created_at)}>{ago(comment.created_at)}{comment.edited_at && ' (edited)'}</small></div>
        {editing === comment.id ? <Writer placeholder="Edit your comment" action="Save" initial={comment.body} autoFocus onCancel={() => setEditing('')} onSend={async body => {
          const result = await send(`${path}/${comment.id}`, 'PATCH', { body, parent });
          change(comment.id, parent, item => ({ ...item, body: result.comment.body, edited_at: result.comment.edited_at }));
          setEditing('');
        }}/> : <Clamp lines={4} className="comment-body"><RichText text={comment.body} onTime={onTime} named={comment.named}/></Clamp>}
        {live && <div className="comment-tools">
          <button type="button" className={`text-button ${comment.liked ? 'on' : ''}`} aria-pressed={!!comment.liked} aria-label={`Like comment, ${comment.likes || 0} likes`} onClick={() => void like(comment, parent)}><ThumbsUp size={16} fill={comment.liked ? 'currentColor' : 'none'}/>{!!comment.likes && compact(comment.likes)}</button>
          <button type="button" className="text-button" onClick={() => { if (signedIn('Sign in to reply.')) setReplying(replying === comment.id ? '' : comment.id); }}>Reply</button>
        </div>}
        {replying === comment.id && <Writer placeholder={`Reply to ${comment.author_name}`} action="Reply" autoFocus onCancel={() => setReplying('')} onSend={async body => {
          const root = parent || comment.id;
          if (!threads[root] && (list?.find(item => item.id === root)?.replies || 0) > 0) await openThread(root);
          await post(body, root);
        }}/>}
        {!parent && (!!comment.replies || !!threads[comment.id]?.length) && <button type="button" className={`thread-button ${threads[comment.id] ? 'open' : ''}`} aria-expanded={!!threads[comment.id]} onClick={() => void openThread(comment.id)}><ChevronDown size={18}/> {comment.replies} {comment.replies === 1 ? 'reply' : 'replies'}</button>}
        {!parent && threads[comment.id] && <div className="thread">{threads[comment.id]!.map(reply => row(reply, comment.id))}</div>}
      </div>
      {(canDelete || live) && <Popover className="menu-panel" trigger={props => <button {...props} type="button" className="icon-button comment-menu" aria-label={`Actions for comment by ${comment.author_name}`}><MoreVertical size={17}/></button>}>{close => {
        const item = (label: string, icon: React.ReactNode, run: () => void) => <button type="button" onClick={() => { close(); run(); }}>{icon} {label}</button>;
        return <>
          {live && owner && !parent && item(comment.pinned ? 'Unpin' : 'Pin', comment.pinned ? <PinOff size={17}/> : <Pin size={17}/>, () => void pin(comment))}
          {live && own && item('Edit', <Pencil size={17}/>, () => setEditing(comment.id))}
          {canDelete && item('Delete', <Trash2 size={17}/>, () => remove(comment, parent))}
          {live && !own && !comment.author_gone && !comment.muted && item(`Mute ${comment.author_name}`, <VolumeX size={17}/>, () => bar(comment, 'mute'))}
          {live && !own && !comment.author_gone && !comment.muted && item(`Block ${comment.author_name}`, <Ban size={17}/>, () => bar(comment, 'block'))}
          {live && !own && item('Report', <Flag size={17}/>, () => report({ video: videoId, comment: comment.id, parent }))}
        </>;
      }}</Popover>}
    </div></article>;
  }

  return <section className="engagement" aria-label="Comments">
    <div className="comments-head"><h2>{total === null ? 'Comments' : amount(total, 'comment')}</h2>
      {live && !!list?.length && <div className="chips small" role="group" aria-label="Sort comments"><button type="button" className={`chip ${sort === 'top' ? 'selected' : ''}`} aria-pressed={sort === 'top'} onClick={() => setSort('top')}>Top</button><button type="button" className={`chip ${sort === 'new' ? 'selected' : ''}`} aria-pressed={sort === 'new'} onClick={() => setSort('new')}>Newest</button></div>}</div>
    {profile ? <Writer placeholder="Add a comment" action="Comment" avatar={<Avatar accountId={profile.id} name={profile.display_name} src={profile.avatar_url} size={38}/>} onSend={body => post(body)}/>
      : profile === null && <p className="muted"><SignInLink className="text-link">Sign in</SignInLink> to join the conversation.</p>}
    {failed ? <p className="muted">Comments did not load. <button type="button" className="text-link" onClick={() => void read(sort)}>Try again</button></p>
      : !list ? <div className="comment-list" role="status" aria-label="Loading comments">{[0, 1, 2].map(i => <div className="comment-inner" key={i}><span className="creator-avatar skeleton"/><div className="comment-main"><div className="skeleton line short"/><div className="skeleton line"/></div></div>)}</div>
      : list.length === 0 ? <p className="muted">No comments yet. Start the conversation.</p>
      : <div className="comment-list">{list.map(comment => row(comment))}</div>}
    {next && <button type="button" className="secondary-button" disabled={loadingMore} onClick={() => void more()}>{loadingMore ? 'Loading…' : 'More comments'}</button>}
  </section>;
}
