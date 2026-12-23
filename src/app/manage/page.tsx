'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ShieldCheck,EyeOff,RotateCcw,Trash2} from 'lucide-react';
import {AppShell} from '@/components/AppShell';
import {api} from '@/lib/client';
import type {Video} from '@/lib/types';
export default function Manage(){const [videos,setVideos]=useState<Video[]>([]);const [message,setMessage]=useState('');const [loading,setLoading]=useState(true);useEffect(()=>{api('/api/manage').then(d=>setVideos(d.videos)).catch(e=>setMessage(e.message)).finally(()=>setLoading(false));},[]);async function action(id:string,value:string){try{const d=await api(`/api/videos/${id}/manage`,{method:'PATCH',body:JSON.stringify({action:value})});setVideos(v=>v.map(x=>x.id===id?{...x,status:d.status}:x));}catch(e){setMessage(e instanceof Error?e.message:'Update failed')}}return <AppShell><div className="manage-page"><div className="eyebrow">MAINTAINER TOOLS</div><h1><ShieldCheck size={30}/> Manage videos</h1><p>Review uploads and control what is visible in the library.</p>{message&&<div className="form-error" role="alert">{message}</div>}{process.env.NEXT_PUBLIC_ATLAS_AWS && <Reports/>}{loading?<div className="empty">Loading…</div>:<div className="manage-list">{videos.map(v=><div className="manage-row" key={v.id}><div><Link href={`/watch/${v.id}`}><strong>{v.title}</strong></Link><p>{v.uploader_name} · {v.subject} · {v.status}</p></div><div className="manage-actions">{v.status==='ready'&&<button onClick={()=>action(v.id,'hide')}><EyeOff size={16}/> Hide</button>}{v.status==='hidden'&&<button onClick={()=>action(v.id,'restore')}><RotateCcw size={16}/> Restore</button>}{v.status!=='removed'&&<button onClick={()=>action(v.id,'remove')}><Trash2 size={16}/> Remove</button>}</div></div>)}</div>}</div></AppShell>}

type Report = {
  id:string; video_id:string; title:string; comment_id?:string;
  thread?:string; reason:string; excerpt?:string;
};

function Reports() {
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/reports').then(data => setReports(data.reports)).catch(err => setError(err.message));
  }, []);
  async function resolve(report:Report, remove=false) {
    setError('');
    try {
      if (remove) {
        const query = report.thread ? '?thread=' + encodeURIComponent(report.thread) : '';
        await api('/api/videos/' + report.video_id + '/comments/' + report.comment_id + query, {method:'DELETE'});
      }
      await api('/api/reports', {method:'DELETE', body:JSON.stringify({id:report.id})});
      setReports(items => items.filter(item => item.id !== report.id));
    } catch (err) { setError(err instanceof Error ? err.message : 'Update failed'); }
  }
  return <section>
    <h2>Reports</h2>
    {error && <p role="alert">{error}</p>}
    {!reports.length && !error && <p>No open reports.</p>}
    {reports.map(report => <article key={report.id} className="manage-row">
      <div><Link href={'/watch/' + report.video_id}><strong>{report.title}</strong></Link>
        <p>{report.comment_id ? 'Comment' : 'Video'} · {report.reason}</p>
        {report.excerpt && <blockquote>{report.excerpt}</blockquote>}</div>
      <div className="manage-actions">
        {report.comment_id && <button onClick={() => resolve(report,true)}>Remove comment</button>}
        <button onClick={() => resolve(report)}>Resolve</button>
      </div>
    </article>)}
    <h2>Uploads</h2>
  </section>;
}
