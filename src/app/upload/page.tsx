'use client';
import { useEffect,useRef,useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UploadCloud,Film,CheckCircle2,Info } from 'lucide-react';
import * as tus from 'tus-js-client';
import { AppShell } from '@/components/AppShell';
import { api } from '@/lib/client';
import { makePoster } from '@/lib/poster';
import { supabaseBrowser } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export default function UploadPage(){
  const router=useRouter();const [profile,setProfile]=useState<Profile|null|undefined>(undefined);const [file,setFile]=useState<File|null>(null);const [title,setTitle]=useState('');const [subject,setSubject]=useState('');const [description,setDescription]=useState('');const [minutes,setMinutes]=useState('');const [declaration,setDeclaration]=useState(false);const [busy,setBusy]=useState(false);const [progress,setProgress]=useState(0);const [message,setMessage]=useState('');const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{api('/api/me').then(d=>setProfile(d.profile)).catch(()=>setProfile(null));},[]);
  function select(selected?:File){if(!selected)return;setFile(selected);if(!title)setTitle(selected.name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' '));}
  async function submit(e:React.FormEvent){e.preventDefault();setMessage('');if(!file)return setMessage('Choose a video file.');if(file.size>2*1024**3)return setMessage('Use a video smaller than 2 GB.');const client=supabaseBrowser();if(!client)return setMessage('Supabase is not configured.');const {data:{session}}=await client.auth.getSession();if(!session)return router.push('/signin');setBusy(true);try{
    const draftKey=`atlas-upload:${session.user.id}:${file.name}:${file.size}:${file.lastModified}`;
    let created:{id:string;source_key:string;poster_key?:string|null;poster_token?:string|null}|null=null;
    const saved=localStorage.getItem(draftKey);
    if(saved){try{const draft=JSON.parse(saved);const existing=await api(`/api/videos/${draft.id}`);if(existing.video.status==='uploading')created=draft;}catch{localStorage.removeItem(draftKey);}}
    const resuming=!!created;
    if(!created){created=await api('/api/videos',{method:'POST',body:JSON.stringify({title,subject,description,mime_type:file.type,bytes:file.size,duration_s:Number(minutes)*60,declaration})});localStorage.setItem(draftKey,JSON.stringify(created));}
    if(!created) throw new Error('Could not create the video');
    const uploadRecord=created;
    const storageUrl=process.env.NEXT_PUBLIC_SUPABASE_STORAGE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL;
    const endpoint=`${storageUrl}/storage/v1/upload/resumable`;
    await new Promise<void>((resolve,reject)=>{const upload=new tus.Upload(file,{endpoint,retryDelays:[0,1000,3000,5000,10000],chunkSize:6*1024*1024,uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,metadata:{bucketName:process.env.NEXT_PUBLIC_SUPABASE_VIDEO_BUCKET||'videos',objectName:uploadRecord.source_key,contentType:file.type,cacheControl:'3600'},headers:{authorization:`Bearer ${session.access_token}`,apikey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||'','x-upsert':'false'},onError:reject,onProgress:(sent,total)=>setProgress(Math.round(sent/total*100)),onSuccess:()=>resolve()});if(resuming)upload.findPreviousUploads().then(previous=>{if(previous.length)upload.resumeFromPreviousUpload(previous[0]);upload.start();}).catch(reject);else upload.start();});
    if(uploadRecord.poster_key && uploadRecord.poster_token){
      const image=await makePoster(file);
      if(image) await client.storage.from(process.env.NEXT_PUBLIC_SUPABASE_POSTER_BUCKET||'video-posters').uploadToSignedUrl(uploadRecord.poster_key,uploadRecord.poster_token,image,{contentType:'image/jpeg'});
    }
    await api(`/api/videos/${uploadRecord.id}/complete`,{method:'POST'});localStorage.removeItem(draftKey);router.push(`/watch/${uploadRecord.id}`);
  }catch(err){setMessage(err instanceof Error?err.message:'Upload failed');setBusy(false);}}
  return <AppShell search={false}><div className="form-page"><div className="page-heading"><div className="eyebrow">CONTRIBUTE TO THE LIBRARY</div><h1>Upload a video</h1><p>Share a lesson, walkthrough or project that helps someone learn.</p></div>{profile===undefined?<p>Checking your account…</p>:!profile?<div className="gate"><h2>Sign in to upload</h2><p>Watching is open to everyone. Sharing a video requires a verified college account.</p><Link href="/signin" className="primary-button">Sign in</Link></div>:profile.state!=='active'?<div className="gate"><h2>Upload unavailable</h2><p>Your account is currently read-only.</p></div>:<form className="upload-form" onSubmit={submit}>
    <div className="form-main"><div className="form-section"><h2>Video file</h2><p className="muted">MP4 or WebM · up to 2 GB · up to 60 minutes</p><input ref={input} className="visually-hidden" type="file" accept=".mp4,.webm,video/mp4,video/webm" onChange={e=>select(e.target.files?.[0])}/><div className="dropzone" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();select(e.dataTransfer.files[0]);}}><div className="drop-icon">{file?<Film size={28}/>:<UploadCloud size={28}/>}</div><strong>{file?file.name:'Drag your video here'}</strong><p>{file?`${(file.size/1024/1024).toFixed(1)} MB selected`:'or choose a file from your device'}</p><button type="button" className="secondary-button" onClick={()=>input.current?.click()}>{file?'Choose another file':'Choose file'}</button></div>{busy&&<div className="progress"><div style={{width:`${progress}%`}}/></div>}{busy&&<p className="muted">Uploading… {progress}%</p>}</div>
    <div className="form-section"><h2>Details</h2><label htmlFor="title">Title <span>*</span></label><input id="title" required minLength={3} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="What will people learn?"/><label htmlFor="subject">Subject <span>*</span></label><input id="subject" required maxLength={80} value={subject} onChange={e=>setSubject(e.target.value)} placeholder="e.g. Digital Signal Processing"/><label htmlFor="duration">Duration in minutes <span>*</span></label><input id="duration" required type="number" min="0.1" max="60" step="0.1" value={minutes} onChange={e=>setMinutes(e.target.value)} placeholder="e.g. 12.5"/><label htmlFor="description">Description</label><textarea id="description" rows={5} maxLength={5000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Add context, topics covered and anything useful to know."/></div></div>
    <div className="form-side"><div className="tip-box"><Info size={19}/><div><strong>Before you publish</strong><p>Only upload videos you created or have permission to share. Avoid personal information about others.</p></div></div><label className="declaration"><input type="checkbox" checked={declaration} onChange={e=>setDeclaration(e.target.checked)} required/><span>This is my own work, or I have the right to share it, and it follows the guidelines.</span></label>{message&&<p className="form-error" role="alert">{message}</p>}<button disabled={busy} className="primary-button full" type="submit"><CheckCircle2 size={18}/>{busy?'Uploading…':'Publish video'}</button><p className="fine-print">Your video will be visible when the upload finishes.</p></div>
  </form>}</div></AppShell>;
}
