'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, Pause, Play, UploadCloud } from 'lucide-react';
import * as tus from 'tus-js-client';
import { AppShell } from '@/components/AppShell';
import { api, ApiError } from '@/lib/client';
import { supabaseBrowser } from '@/lib/supabase';
import type { AssignmentFile, Profile } from '@/lib/types';

type UploadDraft = {
  id: string;
  files: AssignmentFile[];
  form: { title: string; subject: string; semester: string; academicYear: string; description: string; declaration: boolean };
};
type Stage = 'idle' | 'uploading' | 'paused' | 'finishing';

function fileKey(userId: string, files: File[]) {
  return `atlas-assignment:${userId}:${files.map(file => `${file.name}:${file.size}:${file.lastModified}:${file.type}`).join('|')}`;
}
function readDraft(key: string): UploadDraft | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (!parsed || typeof parsed !== 'object') return null;
    const draft = parsed as UploadDraft;
    return typeof draft.id === 'string' && Array.isArray(draft.files) && draft.files.length > 0 ? draft : null;
  } catch { return null; }
}
function saveDraft(key: string, draft: UploadDraft) {
  try { localStorage.setItem(key, JSON.stringify(draft)); } catch { /* Upload works without local persistence. */ }
}
function clearDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* Already finished. */ }
}

export default function AssignmentUploadPage() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const activeUpload = useRef<tus.Upload | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [semester, setSemester] = useState('6');
  const [academicYear, setAcademicYear] = useState(() => {
    const year = new Date().getFullYear();
    return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  });
  const [description, setDescription] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [progress, setProgress] = useState(0);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api('/api/me').then(data => setProfile(data.profile)).catch(() => setProfile(null));
    return () => { void activeUpload.current?.abort(); };
  }, []);

  function selectFiles(selected: File[]) {
    if (stage !== 'idle') return;
    if (selected.length < 1 || selected.length > 5) { setMessage('Choose 1 to 5 files.'); return; }
    if (selected.some(file => !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) || file.size < 1 || file.size > 25 * 1024 * 1024)) {
      setMessage('Use PDF, PNG or JPEG files up to 25 MB each.'); return;
    }
    setFiles(selected);
    setMessage('');
    setProgress(0);
    const draft = profile ? readDraft(fileKey(profile.id, selected)) : null;
    setResumeAvailable(!!draft);
    if (draft?.form) {
      setTitle(draft.form.title); setSubject(draft.form.subject);
      setSemester(draft.form.semester); setAcademicYear(draft.form.academicYear);
      setDescription(draft.form.description); setDeclaration(draft.form.declaration);
    } else if (!title) setTitle(selected[0].name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage('');
    if (!files.length) { setMessage('Choose at least one file.'); return; }
    const client = supabaseBrowser();
    if (!client) { setMessage('Supabase is not configured.'); return; }
    const { data: { session } } = await client.auth.getSession();
    if (!session) { router.push('/signin'); return; }
    const key = fileKey(session.user.id, files);
    setStage('uploading');
    try {
      let draft = readDraft(key);
      if (draft) {
        try {
          const progress = await api(`/api/assignments/${draft.id}/progress`);
          if (progress.status === 'live') { clearDraft(key); router.push(`/assignments/${draft.id}`); return; }
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) { clearDraft(key); draft = null; }
          else throw error;
        }
      }
      if (!draft) {
        const created = await api('/api/assignments', { method: 'POST', body: JSON.stringify({
          title, subject, semester: Number(semester), academic_year: academicYear, description, declaration,
          files: files.map(file => ({ name: file.name, mime: file.type, bytes: file.size })),
        }) });
        draft = { id: created.id, files: created.files, form: { title, subject, semester, academicYear, description, declaration } };
        saveDraft(key, draft);
      }
      if (!draft || draft.files.length !== files.length) throw new Error('Could not prepare the assignment files');
      setResumeAvailable(true);
      const record = draft;
      const progress = await api(`/api/assignments/${record.id}/progress`);
      const uploaded = new Set<string>(progress.uploaded);
      const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
      let finishedBytes = record.files.reduce((sum, row) => sum + (uploaded.has(row.id) ? row.bytes : 0), 0);
      setProgress(Math.round(finishedBytes / totalBytes * 100));

      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        const row = record.files[index];
        if (uploaded.has(row.id)) continue;
        const storageUrl = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
        await new Promise<void>((resolve, reject) => {
          const upload = new tus.Upload(file, {
            endpoint: `${storageUrl}/storage/v1/upload/resumable`,
            chunkSize: 6 * 1024 * 1024,
            retryDelays: [0, 3000, 5000, 10000, 20000],
            uploadDataDuringCreation: true,
            removeFingerprintOnSuccess: true,
            fingerprint: async () => `${session.user.id}:${record.id}:${row.id}:${file.name}:${file.size}:${file.lastModified}`,
            metadata: { bucketName: process.env.NEXT_PUBLIC_SUPABASE_ASSIGNMENT_BUCKET || 'assignments', objectName: row.storage_key, contentType: file.type, cacheControl: '3600' },
            headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '', authorization: `Bearer ${session.access_token}`, 'x-upsert': 'false' },
            onBeforeRequest: async request => {
              const { data: { session: current } } = await client.auth.getSession();
              if (!current) throw new Error('Your sign-in expired. Sign in again to resume.');
              request.setHeader('authorization', `Bearer ${current.access_token}`);
            },
            onProgress: sent => setProgress(Math.round((finishedBytes + sent) / totalBytes * 100)),
            onError: error => { activeUpload.current = null; reject(error); },
            onSuccess: () => { activeUpload.current = null; resolve(); },
          });
          activeUpload.current = upload;
          upload.findPreviousUploads().then(previous => {
            const matching = previous.filter(item => item.metadata.objectName === row.storage_key && item.size === file.size)
              .sort((a, b) => Date.parse(b.creationTime) - Date.parse(a.creationTime));
            if (matching.length) upload.resumeFromPreviousUpload(matching[0]);
            upload.start();
          }).catch(error => { activeUpload.current = null; reject(error); });
        });
        finishedBytes += file.size;
      }
      setStage('finishing');
      await api(`/api/assignments/${record.id}/complete`, { method: 'POST' });
      clearDraft(key);
      router.push(`/assignments/${record.id}`);
    } catch (error) {
      const recoverable = !!readDraft(key);
      const detail = error instanceof Error ? error.message : 'Upload interrupted.';
      setMessage(recoverable ? `${detail} Select the same files to resume.` : detail);
      setResumeAvailable(recoverable);
      setStage('idle');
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

  return <AppShell search={false}><div className="form-page">
    <div className="page-heading"><div className="eyebrow">SHARE AN ASSIGNMENT</div><h1>Upload an assignment</h1><p>Publish work that you created or have permission to share.</p></div>
    {profile === undefined ? <p>Checking your account…</p>
      : !profile ? <div className="gate"><h2>Sign in to upload</h2><p>Anyone can view assignments. Sharing requires a verified college account.</p><Link href="/signin" className="primary-button">Sign in</Link></div>
      : profile.state !== 'active' ? <div className="gate"><h2>Upload unavailable</h2><p>Your account is currently read-only.</p></div>
      : <form className="upload-form" onSubmit={submit}>
        <div className="form-main">
          <div className="form-section"><h2>Files</h2><p className="muted">1 to 5 PDF, PNG or JPEG files · up to 25 MB each</p>
            <input ref={input} className="visually-hidden" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={event => selectFiles(Array.from(event.target.files || []))}/>
            <div className="dropzone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); selectFiles(Array.from(event.dataTransfer.files)); }}><div className="drop-icon"><UploadCloud size={28}/></div><strong>{files.length ? `${files.length} file${files.length === 1 ? '' : 's'} selected` : 'Drag your assignment files here'}</strong><p>{files.length ? files.map(file => file.name).join(', ') : 'or choose files from your device'}</p><button type="button" className="secondary-button" onClick={() => input.current?.click()} disabled={stage !== 'idle'}>Choose files</button></div>
            {resumeAvailable && stage === 'idle' && <p className="resume-hint">An unfinished assignment upload was found. Its details are restored.</p>}
            {stage !== 'idle' && <><div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Assignment upload progress"><div style={{ width: `${progress}%` }}/></div><p className="muted">{stage === 'paused' ? `Paused at ${progress}%` : stage === 'finishing' ? 'Publishing assignment…' : `Uploading… ${progress}%`}</p></>}
            {stage === 'uploading' && <button type="button" className="secondary-button" onClick={pause}><Pause size={16}/> Pause upload</button>}
            {stage === 'paused' && <button type="button" className="secondary-button" onClick={resume}><Play size={16}/> Resume upload</button>}
          </div>
          <div className="form-section"><h2>Assignment details</h2><div className="assignment-form-grid"><div><label htmlFor="branch">Branch</label><input id="branch" value="Electronics and Telecommunication" disabled/></div><div><label htmlFor="semester">Semester <span>*</span></label><select id="semester" value={semester} onChange={event => setSemester(event.target.value)}>{Array.from({ length: 8 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></div></div>
            <label htmlFor="subject">Subject <span>*</span></label><input id="subject" required maxLength={80} value={subject} onChange={event => setSubject(event.target.value)} placeholder="e.g. Digital Signal Processing"/>
            <label htmlFor="academic-year">Academic year <span>*</span></label><input id="academic-year" required pattern="20[0-9]{2}-[0-9]{2}" value={academicYear} onChange={event => setAcademicYear(event.target.value)} placeholder="2026-27"/>
            <label htmlFor="title">Title <span>*</span></label><input id="title" required minLength={3} maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="Assignment title"/>
            <label htmlFor="description">Description</label><textarea id="description" rows={5} maxLength={5000} value={description} onChange={event => setDescription(event.target.value)} placeholder="What does this assignment cover?"/>
          </div>
        </div>
        <div className="form-side"><div className="tip-box"><Info size={19}/><div><strong>Before you publish</strong><p>Share only work you have the right to share. Remove personal information about other people.</p></div></div><label className="declaration"><input type="checkbox" checked={declaration} onChange={event => setDeclaration(event.target.checked)} required/><span>This is my own work, or I have the right to share it, and it follows the guidelines.</span></label>{message && <p className="form-error" role="alert">{message}</p>}<button disabled={stage !== 'idle'} className="primary-button full" type="submit"><CheckCircle2 size={18}/>{stage !== 'idle' ? 'Uploading…' : resumeAvailable ? 'Resume assignment' : 'Publish assignment'}</button><p className="fine-print">The assignment appears in Assignments after every file finishes uploading.</p></div>
      </form>}
  </div></AppShell>;
}
