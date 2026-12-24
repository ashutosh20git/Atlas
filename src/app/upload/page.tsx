'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Info, Pause, Play, UploadCloud } from 'lucide-react';
import * as tus from 'tus-js-client';
import { PlaylistSelect } from '@/components/playlists';
import { SignInLink, useShell } from '@/components/shell-context';
import { useTitle } from '@/components/ui';
import { blank, CaptionsPicker, detailsBody, KnowledgeFields, TextFields, ThumbnailPicker, VisibilityFields, type Details, type Script } from '@/components/VideoFields';
import { noOrigin, OriginFields, sameOrigin, saveOrigin, type OriginDraft } from '@/components/origin';
import { api, ApiError, live, putFile, send } from '@/lib/client';
import { setGuard } from '@/lib/guard';
import { makePoster } from '@/lib/poster';
import { supabaseBrowser } from '@/lib/supabase';
import { PartUpload, steady } from '@/lib/uploader';

type UploadRecord = {
  id: string;
  source_key: string;
  poster_key?: string | null;
  poster_token?: string | null;
};

type UploadDraft = UploadRecord & {
  form?: Partial<Details> & { title: string; description: string; declaration: boolean; playlist?: string; origin?: OriginDraft };
};

type Stage = 'idle' | 'uploading' | 'paused' | 'finalizing' | 'done';

async function readDuration(file: File): Promise<{ duration_s?: number }> {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  try {
    return await new Promise(resolve => {
      const timer = window.setTimeout(() => resolve({}), 5000);
      const finish = () => {
        clearTimeout(timer);
        resolve(Number.isFinite(video.duration) && video.duration > 0 ? { duration_s: video.duration } : {});
      };
      video.onloadedmetadata = video.onerror = finish;
      video.preload = 'metadata';
      video.src = url;
    });
  } finally {
    video.onloadedmetadata = video.onerror = null;
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

const videoTypes = ['video/mp4', 'video/webm'];

function fileProblem(file: File) {
  if (!videoTypes.includes(file.type)) return 'Choose an MP4 or WebM video. Other formats, such as MOV, are not supported.';
  if (file.size === 0) return 'This file is empty. Choose another video.';
  if (file.size > 2 * 1024 ** 3) return 'Use a video of 2 GB or smaller.';
  return '';
}

const tooLong = 'This video is longer than 60 minutes. Choose a shorter one.';

function draftKey(userId: string, file: File) {
  return `atlas-upload:${userId}:${file.name}:${file.size}:${file.lastModified}:${file.type}`;
}

function readDraft(key: string): UploadDraft | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (!value || typeof value !== 'object') return null;
    const draft = value as UploadDraft;
    return typeof draft.id === 'string' && typeof draft.source_key === 'string' ? draft : null;
  } catch { return null; }
}

function saveDraft(key: string, draft: UploadDraft) {
  try { localStorage.setItem(key, JSON.stringify(draft)); } catch { /* Resume across reloads needs browser storage. */ }
}

function clearDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* The upload is already complete. */ }
}

function sizeText(bytes: number) { return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`; }

function timeLeft(value: number) {
  if (value < 60) return `${Math.max(1, Math.round(value))} seconds left`;
  const minutes = Math.round(value / 60);
  return minutes < 60 ? `${minutes} minute${minutes === 1 ? '' : 's'} left` : `${Math.floor(minutes / 60)} h ${minutes % 60} min left`;
}

export default function UploadPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const activeUpload = useRef<{ abort: () => unknown; start: () => unknown; stop?: () => void } | null>(null);
  const { profile, askRules, confirm, toast } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [details, setDetails] = useState<Details>(blank);
  const [origin, setOrigin] = useState<OriginDraft>(noOrigin);
  const [playlist, setPlaylist] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const [poster, setPoster] = useState<Blob | null>(null);
  const [captions, setCaptions] = useState<{ name: string; file: Blob } | null>(null);
  const [script, setScript] = useState<Script | null>(null);
  const preview = useRef<HTMLVideoElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewFails, setPreviewFails] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [progress, setProgress] = useState(0);
  const [pace, setPace] = useState('');
  const [message, setMessage] = useState('');
  const [fileError, setFileError] = useState('');
  const [canPause, setCanPause] = useState(false);
  const samples = useRef<{ at: number; bytes: number }[]>([]);
  const length = useRef<{ file: File; read: Promise<{ duration_s?: number }> } | null>(null);
  useTitle('Upload a video');

  const working = stage !== 'idle' && stage !== 'done';
  useEffect(() => () => { const upload = activeUpload.current; if (upload?.stop) upload.stop(); else void upload?.abort(); }, []);
  useEffect(() => {
    if (!working) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    const over = new AbortController();
    setGuard(() => confirm({ until: over.signal, title: 'Leave while uploading?', text: 'The upload stops. Choose the same file later to continue where it stopped.', yes: 'Leave page' }));
    return () => { window.removeEventListener('beforeunload', warn); setGuard(null); over.abort(); };
  }, [working, confirm]);
  useEffect(() => {
    setPreviewFails(false);
    if (!file) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      // The player lets go of the file first. Otherwise it goes on asking for a link that has ended.
      preview.current?.removeAttribute('src');
      preview.current?.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  function showProgress(bytes: number, total: number) {
    // Parts cut short by a pause are sent again, and the bar waits for them.
    setProgress(now => Math.max(now, Math.min(100, Math.round(bytes / total * 100))));
    const now = Date.now();
    const list = samples.current;
    if (list.length && bytes < list[list.length - 1].bytes) list.length = 0;
    list.push({ at: now, bytes });
    while (list.length > 2 && now - list[0].at > 8000) list.shift();
    const speed = (bytes - list[0].bytes) / Math.max(1, now - list[0].at) * 1000;
    if (now - list[0].at > 700 && speed > 0) setPace(`${sizeText(speed)}/s · ${timeLeft((total - bytes) / speed)}`);
  }
  async function finished(id: string) {
    setGuard(null);
    setProgress(100); setStage('done');
    await new Promise(resolve => setTimeout(resolve, 900));
    router.push(`/watch/${id}`);
  }

  function refuseLong() {
    length.current = null;
    setFile(null); setResumeAvailable(false); setFileError(tooLong);
  }
  function selectFile(selected?: File) {
    if (!selected || stage !== 'idle') return;
    const problem = fileProblem(selected);
    setFileError(problem);
    if (problem) { length.current = null; setFile(null); setResumeAvailable(false); setMessage(''); return; }
    setFile(selected);
    const read = readDuration(selected);
    length.current = { file: selected, read };
    void read.then(({ duration_s = 0 }) => { if (length.current?.file === selected && duration_s >= 3601) refuseLong(); });
    setProgress(0); setPace(''); samples.current = [];
    setMessage(''); setPoster(null);
    const saved = profile ? readDraft(draftKey(profile.id, selected)) : null;
    setResumeAvailable(!!saved);
    if (saved?.form) {
      const { declaration: agreed, playlist: list = '', origin: from = noOrigin, ...form } = saved.form;
      setDetails({ ...blank, ...form });
      setDeclaration(agreed); setPlaylist(list); setOrigin(from);
    } else {
      setDetails(now => ({ ...now, title: selected.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 120) }));
    }
  }

  async function completeUpload(id: string, attempts = 1) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      try { return await steady(() => api(`/api/videos/${id}/complete`, { method: 'POST' })); }
      catch (error) {
        if (!(error instanceof ApiError) || error.status !== 409 || attempt === attempts - 1) throw error;
        await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 1000));
      }
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage('');
    if (!file) { setMessage('Choose a video file.'); return; }
    if (profile && profile.upload_terms_version < 1) {
      setMessage('Accept the upload rules, then publish your video.');
      askRules(() => setMessage(''));
      return;
    }
    const client = supabaseBrowser();
    if (!client) { setMessage('Supabase is not configured.'); return; }
    const { data: { session } } = await client.auth.getSession();
    if (!session) { router.push('/signin'); return; }

    const key = draftKey(session.user.id, file);
    setProgress(0); setCanPause(false); setPace(''); samples.current = [];
    setStage('uploading');
    const measured = length.current?.file === file ? await length.current.read : {};
    if ((measured.duration_s || 0) >= 3601) { setStage('idle'); refuseLong(); return; }
    try {
      let record: UploadRecord | null = null;
      const saved = readDraft(key);
      if (saved) {
        try {
          const existing = await api(`/api/videos/${saved.id}`);
          if (existing.video.status === 'ready' || existing.video.status === 'processing') {
            clearDraft(key);
            await finished(saved.id);
            return;
          }
          if (existing.video.status === 'uploading' && existing.video.source_key === saved.source_key) record = saved;
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) clearDraft(key);
          else throw error;
        }
      }

      const resuming = !!record;
      if (!record) {
        const metadata = process.env.NEXT_PUBLIC_ATLAS_AWS ? {} : measured;
        record = await api('/api/videos', { method: 'POST', body: JSON.stringify({
          ...detailsBody(details), mime_type: file.type, bytes: file.size,
          declaration, ...metadata,
        }) });
      }
      if (!record) throw new Error('Could not create the video');
      if (resuming && live) await api(`/api/videos/${record.id}`, { method: 'PATCH', body: JSON.stringify(detailsBody(details)) });
      const uploadRecord = record;
      saveDraft(key, { ...uploadRecord, form: { ...details, declaration, playlist, origin } });
      setResumeAvailable(!!readDraft(key));

      if (process.env.NEXT_PUBLIC_ATLAS_AWS) {
        const upload = new PartUpload(uploadRecord.id, file, bytes => showProgress(bytes, file.size));
        activeUpload.current = { abort: () => upload.pause(), start: () => upload.resume(), stop: () => upload.stop() };
        setCanPause(true);
        await upload.run();
        activeUpload.current = null;
        setStage('finalizing');
        // The video matters more than its extras, so a failed picture does not stop it.
        const extras = await Promise.allSettled([poster && steady(() => putFile('poster', poster, uploadRecord.id)), captions && steady(() => putFile('captions', captions.file, uploadRecord.id)),
          script && steady(() => putFile('transcript', script.file, uploadRecord.id, false, script.by)), !sameOrigin(origin, noOrigin) && steady(() => saveOrigin(uploadRecord.id, origin))]);
        if (extras.some(item => item.status === 'rejected')) toast('The thumbnail, captions, transcript or origin was not saved. Add it again from Creator Studio.');
        const result = await completeUpload(uploadRecord.id,3);
        if (result?.status === 'failed') {
          // Nothing to resume: this file cannot be played. The details stay for the next one.
          clearDraft(key);
          length.current = null;
          setFile(null); setResumeAvailable(false); setPoster(null); setFileError(result.message);
          setStage('idle');
          return;
        }
        if (playlist) await steady(() => send(`/api/playlists/${playlist}`, 'POST', { videos: [uploadRecord.id] })).catch(() => toast('The video was not added to the playlist. Add it from the playlist page.'));
        clearDraft(key);
        await finished(uploadRecord.id);
        return;
      }
      if (resuming) {
        try {
          await completeUpload(uploadRecord.id);
          clearDraft(key);
          await finished(uploadRecord.id);
          return;
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 409) throw error;
        }
      }

      const storageUrl = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
      const endpoint = `${storageUrl}/storage/v1/upload/resumable`;
      await new Promise<void>((resolve, reject) => {
        const upload = new tus.Upload(file, {
          endpoint,
          chunkSize: 6 * 1024 * 1024,
          retryDelays: [0, 3000, 5000, 10000, 20000],
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          fingerprint: async () => `${session.user.id}:${uploadRecord.id}:${file.name}:${file.size}:${file.lastModified}`,
          metadata: {
            bucketName: process.env.NEXT_PUBLIC_SUPABASE_VIDEO_BUCKET || 'videos',
            objectName: uploadRecord.source_key,
            contentType: file.type,
            cacheControl: '3600',
          },
          headers: {
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
            authorization: `Bearer ${session.access_token}`,
            'x-upsert': 'false',
          },
          onBeforeRequest: async request => {
            const { data: { session: current } } = await client.auth.getSession();
            if (!current) throw new Error('Your sign-in expired. Sign in again to resume.');
            request.setHeader('authorization', `Bearer ${current.access_token}`);
          },
          onProgress: showProgress,
          onError: error => { activeUpload.current = null; reject(error); },
          onSuccess: () => { activeUpload.current = null; resolve(); },
        });
        activeUpload.current = upload;
        setCanPause(true);
        upload.findPreviousUploads()
          .then(previous => {
            const matching = previous
              .filter(item => item.metadata.objectName === uploadRecord.source_key && item.size === file.size)
              .sort((a, b) => Date.parse(b.creationTime) - Date.parse(a.creationTime));
            if (matching.length) upload.resumeFromPreviousUpload(matching[0]);
            upload.start();
          })
          .catch(error => { activeUpload.current = null; reject(error); });
      });

      setStage('finalizing');
      if (uploadRecord.poster_key && uploadRecord.poster_token) {
        const image = poster || await makePoster(file);
        if (image) await client.storage.from(process.env.NEXT_PUBLIC_SUPABASE_POSTER_BUCKET || 'video-posters')
          .uploadToSignedUrl(uploadRecord.poster_key, uploadRecord.poster_token, image, { contentType: 'image/jpeg' });
      }
      await completeUpload(uploadRecord.id, 3);
      clearDraft(key);
      await finished(uploadRecord.id);
    } catch (error) {
      activeUpload.current = null;
      const recoverable = !!readDraft(key);
      const detail = error instanceof Error ? error.message : 'Upload interrupted.';
      setMessage(recoverable ? `${detail} Select the same file to resume.` : detail);
      setStage('idle');
      setResumeAvailable(recoverable);
    }
  }

  async function pause() {
    const upload = activeUpload.current;
    if (!upload || stage !== 'uploading') return;
    await upload.abort();
    if (activeUpload.current === upload) { setPace(''); setStage('paused'); }
  }

  function resume() {
    if (!activeUpload.current || stage !== 'paused') return;
    samples.current = [];
    setStage('uploading');
    activeUpload.current.start();
  }

  const status = stage === 'paused' ? `Paused at ${progress}%` : stage === 'finalizing' ? 'Finishing your video…' : stage === 'done' ? 'Upload complete' : `Uploading… ${progress}%`;

  return <div className="form-page">
    <div className="page-heading"><div className="eyebrow">CREATE</div><h1>Upload a video</h1><p>Share a video with the Atlas community.</p></div>
    {profile === undefined ? <p>Checking your account…</p>
      : !profile ? <div className="gate"><h2>Sign in to upload</h2><p>Create an account or sign in with your email and password.</p><SignInLink className="primary-button">Sign in</SignInLink></div>
      : profile.state !== 'active' ? <div className="gate"><h2>Upload unavailable</h2><p>Your account is currently read-only.</p></div>
      : <form className="upload-form" onSubmit={submit}>
        <div className="form-main">
          <div className="form-section"><h2>Video file</h2><p className="muted">MP4 or WebM · up to 2 GB · up to 60 minutes</p>
            <input ref={fileInput} className="visually-hidden" type="file" aria-label="Video file" accept=".mp4,.webm,video/mp4,video/webm" onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ''; }}/>
            <div className={`dropzone ${dragging ? 'dragging' : ''} ${file ? 'chosen' : ''}`} onDragEnter={event => { event.preventDefault(); if (stage === 'idle') setDragging(true); }} onDragOver={event => event.preventDefault()}
              onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }} onDrop={event => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files[0]); }}>
              {file && previewUrl && !previewFails ? <video ref={element => { if (element) preview.current = element; }} className="upload-preview" src={previewUrl} controls muted playsInline preload="metadata" aria-label="Preview of your video" onError={() => setPreviewFails(true)}/> : <div className="drop-icon"><UploadCloud size={28}/></div>}
              <strong>{file ? file.name : dragging ? 'Drop it here' : 'Drag your video here'}</strong>
              <p>{file ? `${sizeText(file.size)} selected` : 'or choose a file from your device'}</p>
              {file && previewFails && <p>This browser cannot show a preview. You can still try to upload the file.</p>}
              <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()} disabled={stage !== 'idle'}>{file ? 'Choose another file' : 'Choose file'}</button>
            </div>
            {fileError && <p className="form-error" role="alert">{fileError}</p>}
            {resumeAvailable && stage === 'idle' && <p className="resume-hint">An unfinished upload was found for this file. Its saved details are restored.</p>}
            <p className="fine-print upload-help">Select the same file again to resume an interrupted upload.</p>
          </div>
          <fieldset className="form-section" disabled={stage !== 'idle'}><h2>Details</h2>
            <TextFields value={details} onChange={setDetails}/>
            {file && <ThumbnailPicker source={file} value={poster} onChange={setPoster} suggest/>}
            {live && <CaptionsPicker value={captions} onChange={setCaptions}/>}
            {live && <KnowledgeFields value={details} onChange={setDetails} script={script} onScript={setScript}/>}
            {live && <OriginFields value={origin} onChange={setOrigin}/>}
          </fieldset>
        </div>
        <div className="form-side">
          {live && <fieldset className="side-section" disabled={stage !== 'idle'}><VisibilityFields value={details} onChange={setDetails}/></fieldset>}
          {live && <fieldset className="side-section playlist-field" disabled={stage !== 'idle'}><PlaylistSelect value={playlist} onChange={setPlaylist}/></fieldset>}
          <div className="tip-box"><Info size={19}/><div><strong>Before you publish</strong><p>Only upload videos you created or have permission to share. Avoid personal information about others.</p></div></div>
          <label className="declaration"><input type="checkbox" checked={declaration} onChange={event => setDeclaration(event.target.checked)} required/><span>This is my own work, or I have the right to share it, and it follows the guidelines.</span></label>
          {stage !== 'idle' && <div className={`upload-status ${stage}`}>
            <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Video upload progress"><div style={{ width: `${progress}%` }}/></div>
            <p role="status">{stage === 'done' && <span className="done-tick"><Check size={15}/></span>}{status}</p>{stage === 'uploading' && pace && <small>{pace}</small>}
            {stage === 'uploading' && <button type="button" className="secondary-button" onClick={pause} disabled={!canPause}><Pause size={16}/> Pause upload</button>}
            {stage === 'paused' && <button type="button" className="secondary-button" onClick={resume}><Play size={16}/> Resume upload</button>}
          </div>}
          {message && <p className="form-error" role="alert">{message}</p>}
          <button disabled={stage !== 'idle'} className="primary-button full" type="submit"><CheckCircle2 size={18}/>{stage !== 'idle' ? 'Uploading…' : resumeAvailable ? 'Resume upload' : details.visibility === 'public' ? 'Publish video' : details.visibility === 'scheduled' ? 'Schedule video' : 'Upload video'}</button>
          <p className="fine-print">{details.visibility === 'public' ? 'Your video becomes visible after processing.' : 'You can change who can watch later in Creator Studio.'}</p>
        </div>
      </form>}
  </div>;
}
