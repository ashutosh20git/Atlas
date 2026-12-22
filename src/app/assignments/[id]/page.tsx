'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, FileText, Share2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { SubscribeButton } from '@/components/SubscribeButton';
import { AssignmentVote } from '@/components/AssignmentVote';
import { AssignmentAssistant } from '@/components/AssignmentAssistant';
import { api } from '@/lib/client';
import type { Assignment, AssignmentFile } from '@/lib/types';

export default function AssignmentPage() {
  const id = useParams<{ id: string }>().id;
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [files, setFiles] = useState<AssignmentFile[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    api(`/api/assignments/${id}`)
      .then(data => { setAssignment(data.assignment); setFiles(data.files); })
      .catch(cause => setError(cause instanceof Error ? cause.message : 'Assignment unavailable'));
  }, [id]);

  async function viewFile(file: AssignmentFile) {
    try {
      setError('');
      const data = await api(`/api/assignments/${id}/files/${file.id}`);
      setSelected(file.id);
      setUrl(data.url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'File unavailable'); }
  }

  async function share() {
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const currentFile = files.find(file => file.id === selected);
  return <AppShell><div className="assignment-detail">
    <Link href="/assignments" className="back-link"><ArrowLeft size={17}/> All assignments</Link>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!assignment ? !error && <div className="empty">Loading assignment…</div> : <>
      <div className="assignment-detail-heading"><div><div className="eyebrow">{assignment.subject.toUpperCase()} · SEMESTER {assignment.semester}</div><h1>{assignment.title}</h1><p>{assignment.uploader_name} · {assignment.academic_year} · {new Date(assignment.created_at).toLocaleDateString()}</p><SubscribeButton channelId={assignment.uploader_id}/></div><button className="secondary-button" onClick={share}><Share2 size={16}/>{copied ? 'Copied' : 'Share'}</button></div>
      <div className="assignment-detail-votes"><AssignmentVote id={assignment.id} upvotes={assignment.upvote_count} downvotes={assignment.downvote_count} initialVote={assignment.my_vote}/></div>
      {assignment.description && <p className="assignment-description">{assignment.description}</p>}
      <div className="assignment-detail-layout"><div className="assignment-files"><h2>Files</h2>{files.map(file => <button key={file.id} className={`assignment-file ${selected === file.id ? 'selected' : ''}`} onClick={() => viewFile(file)}><FileText size={20}/><span><strong>{file.original_name}</strong><small>{(file.bytes / 1024 / 1024).toFixed(1)} MB · {file.mime === 'application/pdf' ? 'PDF' : 'Image'}</small></span></button>)}</div>
        <div className="assignment-preview">{!currentFile ? <div className="assignment-preview-empty">Choose a file to view it here.</div> : currentFile.mime === 'application/pdf' ? <iframe title={currentFile.original_name} src={url}/> : <img src={url} alt={currentFile.original_name}/>}</div>
      </div>
      <AssignmentAssistant key={assignment.id} assignmentId={assignment.id} title={assignment.title} files={files} selectedFileId={selected}/>
    </>}
  </div></AppShell>;
}
