'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { NotFoundMessage } from '@/components/NotFoundMessage';
import { useShell } from '@/components/shell-context';
import { Problem } from '@/components/ui';
import { CaptionsPicker, detailsBody, detailsOf, KnowledgeFields, TextFields, ThumbnailPicker, VisibilityFields, type Details, type Script } from '@/components/VideoFields';
import { Collaborators, noOrigin, originDraft, OriginFields, sameOrigin, saveOrigin, type OriginDraft } from '@/components/origin';
import { Personal } from '@/components/VideoLists';
import { api, ApiError, playLinks, putFile, reason, send, tracked } from '@/lib/client';
import { setGuard } from '@/lib/guard';
import type { Origin, Video } from '@/lib/types';

function Edit({ id }: { id: string }) {
  const router = useRouter();
  const { profile, toast, confirm } = useShell();
  const [video, setVideo] = useState<Video | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [poster, setPoster] = useState<Blob | null>(null);
  const [captions, setCaptions] = useState<{ name: string; file: Blob } | null>(null);
  const [script, setScript] = useState<Script | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [draft, setDraft] = useState<OriginDraft>(noOrigin);
  const [problem, setProblem] = useState<{ text: string; missing: boolean } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setProblem(null);
    tracked(api(`/api/videos/${id}`)).then(({ video: found }: { video: Video }) => {
      if (!active) return;
      setVideo(found); setDetails(detailsOf(found));
      api(`/api/v1/videos/${id}/provenance`).then((said: Origin) => { if (active) { setOrigin(said); setDraft(originDraft(said)); } }).catch(() => {});
      if (found.status === 'ready') playLinks(id).then(links => { if (active) setSource(links.urls?.['480'] || links.url); }).catch(() => {});
    }).catch(cause => { if (active) setProblem({ text: reason(cause, 'Check your connection and try again.'), missing: cause instanceof ApiError && cause.status === 404 }); });
    return () => { active = false; };
  }, [id, attempt]);

  const changed = !!video && !!details && (JSON.stringify(details) !== JSON.stringify(detailsOf(video)) || !!poster || !!captions || !!script || (!!origin && !sameOrigin(draft, originDraft(origin))));
  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    setGuard(() => confirm({ title: 'Leave without saving?', text: 'Your changes to this video will be lost.', yes: 'Leave page' }));
    return () => { window.removeEventListener('beforeunload', warn); setGuard(null); };
  }, [changed, confirm]);

  if (problem?.missing || (video && profile && video.uploader_id !== profile.id)) return <NotFoundMessage title="Video not found" text="You can only edit your own videos."/>;
  if (problem) return <Problem page text={problem.text} onRetry={() => setAttempt(value => value + 1)}/>;
  if (!video || !details) return <div className="form-page"><div className="skeleton line title"/><div className="skeleton block"/></div>;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      if (poster) { await putFile('poster', poster, id); setPoster(null); }
      if (captions) { await putFile('captions', captions.file, id); setCaptions(null); }
      if (script) { await putFile('transcript', script.file, id, false, script.by); setScript(null); }
      if (origin && !sameOrigin(draft, originDraft(origin))) { const said = await saveOrigin(id, draft); setOrigin(said); setDraft(originDraft(said)); }
      await send(`/api/videos/${id}`, 'PATCH', detailsBody(details!, detailsOf(video!)));
      const { video: fresh } = await api(`/api/videos/${id}`);
      setVideo(fresh); setDetails(detailsOf(fresh));
      toast('Changes saved');
    } catch (cause) { setMessage(reason(cause, 'Your changes were not saved. Try again.')); }
    finally { setBusy(false); }
  }
  async function dropCaptions() {
    try { await send('/api/images', 'PATCH', { kind: 'captions', id, version: null }); setVideo(now => now && { ...now, captions_url: null }); toast('Captions removed'); }
    catch (cause) { toast(reason(cause, 'Could not remove the captions.')); }
  }
  async function dropScript() {
    if (!await confirm({ title: 'Remove the transcript?', text: 'Search no longer finds what is said in this video.', yes: 'Remove transcript' })) return;
    try { await send('/api/images', 'PATCH', { kind: 'transcript', id, version: null }); setVideo(now => now && { ...now, transcript: null }); toast('Transcript removed'); }
    catch (cause) { toast(reason(cause, 'Could not remove the transcript.')); }
  }
  async function remove() {
    if (!await confirm({ title: `Delete “${video!.title}”?`, text: 'It disappears from Atlas for everyone. You cannot undo this.', yes: 'Delete video' })) return;
    try { await send(`/api/videos/${id}`, 'DELETE'); setGuard(null); toast('Video deleted'); router.push('/studio'); }
    catch (cause) { toast(reason(cause, 'Could not delete this video.')); }
  }

  return <div className="form-page">
    <Link href="/studio" className="back-link"><ArrowLeft size={17}/> Creator Studio</Link>
    <div className="page-heading"><h1>Edit video</h1></div>
    <form className="upload-form" onSubmit={save}>
      <div className="form-main"><div className="form-section"><h2>Details</h2><TextFields value={details} onChange={setDetails}/>
        <ThumbnailPicker source={source} current={video.poster_url} value={poster} onChange={setPoster}/>
        <CaptionsPicker has={!!video.captions_url} value={captions} onChange={setCaptions} onRemove={() => void dropCaptions()}/>
        <KnowledgeFields value={details} onChange={setDetails} script={script} onScript={setScript} has={video.transcript} onRemoveScript={() => void dropScript()}/>
        {origin && <OriginFields value={draft} onChange={setDraft}/>}</div></div>
      <div className="form-side"><div className="side-section"><VisibilityFields value={details} onChange={setDetails}/></div>
        {message && <p className="form-error" role="alert">{message}</p>}
        <button className="primary-button full" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save changes'}</button>
        <Link href={`/watch/${id}`} className="secondary-button full">View video</Link>
        <button type="button" className="text-button danger full" onClick={() => void remove()}><Trash2 size={17}/> Delete video</button></div>
    </form>
    {origin && <Collaborators id={id} list={origin.collaborators} onChange={collaborators => setOrigin(now => now && { ...now, collaborators })}/>}
  </div>;
}

export default function Page() {
  const id = useParams<{ id: string }>().id;
  return <Personal title="Edit video" why="Sign in to manage your videos."><Edit id={id}/></Personal>;
}
