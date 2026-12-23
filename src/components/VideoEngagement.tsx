'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageCircle, ThumbsUp, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/client';

type Comment = { id: string; author_id: string; author_name: string; body: string; created_at: string };

export function VideoEngagement({ videoId, viewerId, creatorId, moderator }: { videoId: string; viewerId?: string; creatorId: string; moderator?: boolean }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    Promise.all([api(`/api/videos/${videoId}/likes`), api(`/api/videos/${videoId}/comments`)]).then(([likeData, commentData]) => {
      if (active) { setLikes(likeData.count); setLiked(likeData.liked); setComments(commentData.comments); setNext(commentData.next); }
    }).catch(() => { if (active) setMessage('Comments and likes are temporarily unavailable.'); });
    return () => { active = false; };
  }, [videoId, viewerId]);
  async function toggleLike() {
    if (!viewerId) { setMessage('Sign in to like this video.'); return; }
    setBusy(true); setMessage('');
    try {
      await api(`/api/videos/${videoId}/likes`, { method: liked ? 'DELETE' : 'POST' });
      setLikes(value => value + (liked ? -1 : 1)); setLiked(!liked);
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not update like'); }
    finally { setBusy(false); }
  }
  async function post(event: React.FormEvent) {
    event.preventDefault(); if (!body.trim()) return;
    setBusy(true); setMessage('');
    try {
      const data = await api(`/api/videos/${videoId}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
      setComments(current => [data.comment, ...current]); setBody('');
    } catch (cause) { setMessage(cause instanceof ApiError ? cause.message : 'Could not post comment'); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    setMessage('');
    try { await api(`/api/videos/${videoId}/comments/${id}`, { method: 'DELETE' }); setComments(current => current.filter(comment => comment.id !== id)); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not remove comment'); }
  }
  async function more() {
    if (!next) return;
    try {
      const data = await api(`/api/videos/${videoId}/comments?before=${encodeURIComponent(next)}`);
      setComments(current => [...current, ...data.comments]); setNext(data.next);
    } catch { setMessage('Could not load more comments.'); }
  }
  return <section className="engagement" aria-label="Video engagement">
    <button type="button" className={`like-button ${liked ? 'selected' : ''}`} onClick={toggleLike} disabled={busy} aria-pressed={liked}><ThumbsUp size={17}/> {likes.toLocaleString()} Likes</button>
    <h2><MessageCircle size={19}/> Comments</h2>
    {viewerId ? <form onSubmit={post} className="comment-form"><textarea value={body} onChange={event => setBody(event.target.value)} maxLength={2000} rows={3} placeholder="Add a comment" aria-label="Add a comment"/><button className="primary-button" disabled={busy || !body.trim()}>Comment</button></form>
      : <p><Link href="/signin">Sign in</Link> to join the conversation.</p>}
    {message && <p className="form-error" role="alert">{message}</p>}
    <div className="comment-list">{comments.map(comment => <article className="comment" key={comment.id}>
      <Link href={`/channel/${comment.author_id}`} className="creator-avatar">{comment.author_name.slice(0, 1).toUpperCase()}</Link>
      <div><div className="comment-head"><Link href={`/channel/${comment.author_id}`}>{comment.author_name}</Link><small>{new Date(comment.created_at).toLocaleDateString()}</small></div><p>{comment.body}</p></div>
      {(viewerId === comment.author_id || viewerId === creatorId || moderator) && <button className="comment-remove" aria-label="Remove comment" title="Remove comment" onClick={() => remove(comment.id)}><Trash2 size={15}/></button>}
    </article>)}</div>
    {next && <button className="secondary-button" onClick={more}>More comments</button>}
  </section>;
}
