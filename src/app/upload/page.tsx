'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Film, Info, Pause, Play, UploadCloud } from 'lucide-react';
import * as tus from 'tus-js-client';
import { AppShell } from '@/components/AppShell';
import { api, ApiError } from '@/lib/client';
import { makePoster } from '@/lib/poster';
import { supabaseBrowser } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

type UploadRecord = {
  id: string;
  source_key: string;
  poster_key?: string | null;
  poster_token?: string | null;
};

type UploadDraft = UploadRecord & {
  form?: { title: string; subject: string; description: string; declaration: boolean };
};

type Stage = 'idle' | 'uploading' | 'paused' | 'finalizing';

// The legacy storage backend has no MediaConvert worker.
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

export default function UploadPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const activeUpload = useRef<Pick<tus.Upload,'abort'|'start'> | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [fileError, setFileError] = useState('');
  const [canPause, setCanPause] = useState(false);
  const [rulesRequest, setRulesRequest] = useState(0);

  useEffect(() => {
    api('/api/me').then(data => setProfile(data.profile)).catch(() => setProfile(null));
    return () => { void activeUpload.current?.abort(); };
  }, []);

  function selectFile(selected?: File) {
    if (!selected || stage !== 'idle') return;
    const problem = fileProblem(selected);
    setFileError(problem);
    if (problem) { setFile(null); setResumeAvailable(false); setMessage(''); return; }
    setFile(selected);
    setProgress(0);
    setMessage('');
    const saved = profile ? readDraft(draftKey(profile.id, selected)) : null;
    setResumeAvailable(!!saved);
    if (saved?.form) {
      setTitle(saved.form.title);
      setSubject(saved.form.subject);
      setDescription(saved.form.description);
      setDeclaration(saved.form.declaration);
    } else {
      setTitle(selected.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '));
    }
  }

  async function completeUpload(id: string, attempts = 1) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      try { await api(`/api/videos/${id}/complete`, { method: 'POST' }); return; }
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
      setRulesRequest(value => value + 1);
      return;
    }
    const client = supabaseBrowser();
    if (!client) { setMessage('Supabase is not configured.'); return; }
    const { data: { session } } = await client.auth.getSession();
    if (!session) { router.push('/signin'); return; }

    const key = draftKey(session.user.id, file);
    setCanPause(false);
    setStage('uploading');
    try {
      let record: UploadRecord | null = null;
      const saved = readDraft(key);
      if (saved) {
        try {
          const existing = await api(`/api/videos/${saved.id}`);
          if (existing.video.status === 'ready') {
            clearDraft(key);
            router.push(`/watch/${saved.id}`);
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
        const metadata = process.env.NEXT_PUBLIC_ATLAS_AWS ? {} : await readDuration(file);
        record = await api('/api/videos', { method: 'POST', body: JSON.stringify({
          title, subject, description, mime_type: file.type, bytes: file.size,
          declaration, ...metadata,
        }) });
      }
      if (!record) throw new Error('Could not create the video');
      const uploadRecord = record;
      saveDraft(key, { ...uploadRecord, form: { title, subject, description, declaration } });
      setResumeAvailable(!!readDraft(key));

      if (process.env.NEXT_PUBLIC_ATLAS_AWS) {
        const {chunk,urls} = await api(`/api/videos/${uploadRecord.id}/parts`,{method:'POST'});
        let paused = false;
        let resumePart = () => {};
        const controller = new AbortController();
        activeUpload.current = {
          abort: async () => { paused = true; },
          start: () => { paused = false; resumePart(); }
        };
        setCanPause(true);
        for (let i=0; i<urls.length; i++) {
          if (paused) await new Promise<void>(resolve => { resumePart = resolve; });
          if (urls[i]) {
            const response = await fetch(urls[i], {method:'PUT',body:file.slice(i*chunk,(i+1)*chunk),signal:controller.signal});
            if (!response.ok) throw new Error('Part upload failed.');
          }
          setProgress(Math.round((i+1)*100/urls.length));
        }
        activeUpload.current = null;
        setStage('finalizing');
        await completeUpload(uploadRecord.id,3);
        clearDraft(key);
        router.push(`/watch/${uploadRecord.id}`);
        return;
      }
      if (resuming) {
        try {
          await completeUpload(uploadRecord.id);
          clearDraft(key);
          router.push(`/watch/${uploadRecord.id}`);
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
          onProgress: (sent, total) => setProgress(Math.round(sent / total * 100)),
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
        const image = await makePoster(file);
        if (image) await client.storage.from(process.env.NEXT_PUBLIC_SUPABASE_POSTER_BUCKET || 'video-posters')
          .uploadToSignedUrl(uploadRecord.poster_key, uploadRecord.poster_token, image, { contentType: 'image/jpeg' });
      }
      await completeUpload(uploadRecord.id, 3);
      clearDraft(key);
      router.push(`/watch/${uploadRecord.id}`);
    } catch (error) {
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
    if (activeUpload.current === upload) setStage('paused');
  }

  function resume() {
    if (!activeUpload.current || stage !== 'paused') return;
    setStage('uploading');
    activeUpload.current.start();
  }

  return <AppShell search={false} rulesRequest={rulesRequest} onRulesAccepted={() => {
    setProfile(current => current ? { ...current, upload_terms_version: 1 } : current);
    setMessage('');
  }}><div className="form-page">
    <div className="page-heading"><div className="eyebrow">CREATE</div><h1>Upload a video</h1><p>Share a video with the Atlas community.</p></div>
    {profile === undefined ? <p>Checking your account…</p>
      : !profile ? <div className="gate"><h2>Sign in to upload</h2><p>Create an account or sign in with your email and password.</p><Link href="/signin" className="primary-button">Sign in</Link></div>
      : profile.state !== 'active' ? <div className="gate"><h2>Upload unavailable</h2><p>Your account is currently read-only.</p></div>
      : <form className="upload-form" onSubmit={submit}>
        <div className="form-main">
          <div className="form-section"><h2>Video file</h2><p className="muted">MP4 or WebM · up to 2 GB · up to 60 minutes</p>
            <input ref={fileInput} className="visually-hidden" type="file" accept=".mp4,.webm,video/mp4,video/webm" onChange={event => selectFile(event.target.files?.[0])}/>
            <div className="dropzone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); selectFile(event.dataTransfer.files[0]); }}>
              <div className="drop-icon">{file ? <Film size={28}/> : <UploadCloud size={28}/>}</div>
              <strong>{file ? file.name : 'Drag your video here'}</strong>
              <p>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB selected` : 'or choose a file from your device'}</p>
              <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()} disabled={stage !== 'idle'}>{file ? 'Choose another file' : 'Choose file'}</button>
            </div>
            {fileError && <p className="form-error" role="alert">{fileError}</p>}
            {resumeAvailable && stage === 'idle' && <p className="resume-hint">An unfinished upload was found for this file. Its saved details are restored.</p>}
            {stage !== 'idle' && <><div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Video upload progress"><div style={{ width: `${progress}%` }}/></div><p className="muted">{stage === 'paused' ? `Paused at ${progress}%` : stage === 'finalizing' ? 'Finishing your video…' : `Uploading… ${progress}%`}</p></>}
            {stage === 'uploading' && <button type="button" className="secondary-button" onClick={pause} disabled={!canPause}><Pause size={16}/> Pause upload</button>}
            {stage === 'paused' && <button type="button" className="secondary-button" onClick={resume}><Play size={16}/> Resume upload</button>}
            <p className="fine-print upload-help">Select the same file again to resume an interrupted upload.</p>
          </div>
          <div className="form-section"><h2>Details</h2>
            <label htmlFor="title">Title <span>*</span></label><input id="title" required minLength={3} maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="Name your video"/>
            <label htmlFor="subject">Topic <span>*</span></label><input id="subject" required maxLength={80} value={subject} onChange={event => setSubject(event.target.value)} placeholder="What is your video about?"/>
            <label htmlFor="description">Description</label><textarea id="description" rows={5} maxLength={5000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Add context, topics covered and anything useful to know."/>
          </div>
        </div>
        <div className="form-side"><div className="tip-box"><Info size={19}/><div><strong>Before you publish</strong><p>Only upload videos you created or have permission to share. Avoid personal information about others.</p></div></div>
          <label className="declaration"><input type="checkbox" checked={declaration} onChange={event => setDeclaration(event.target.checked)} required/><span>This is my own work, or I have the right to share it, and it follows the guidelines.</span></label>
          {message && <p className="form-error" role="alert">{message}</p>}
          <button disabled={stage !== 'idle'} className="primary-button full" type="submit"><CheckCircle2 size={18}/>{stage !== 'idle' ? 'Uploading…' : resumeAvailable ? 'Resume upload' : 'Publish video'}</button>
          <p className="fine-print">Your video becomes visible after processing.</p>
        </div>
      </form>}
  </div></AppShell>;
}
