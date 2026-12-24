'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { StaffDialog, type StaffQuestion } from './dialogs';
import { useShell } from './shell-context';
import { TopicEditor } from './TopicEditor';
import { useTitle } from './ui';
import { api, reason, send } from '@/lib/client';

type Ticket={id:string;category:string;status:string;detail:string;email:string};
type Site={announcement:string;featured:string[];rollout:number;api?:number};
type Day={users:number;uploads:number;views?:number;bytes:number;usd?:string};
type Overview={days:Record<string,Day>; bytes:number; next?:string|null; videos:{id:string;title:string}[];
  staff:{id:string;name:string;staff:string}[];site:Partial<Site>};
const size=(n:number)=>n>=1073741824?(n/1073741824).toFixed(2)+' GB':(n/1048576).toFixed(1)+' MB';

export function Dashboard() {
  useTitle('Dashboard');
  const {profile,toast}=useShell();
  const owner=profile?.role==='maintainer';
  const admin=owner || profile?.staff==='admin';
  const support=admin || profile?.staff==='support';
  const [data,setData]=useState<Overview>();
  const [tickets,setTickets]=useState<Ticket[]>([]);
  const [error,setError]=useState('');
  const [site,setSite]=useState<Site>({announcement:'',featured:[],rollout:100});
  const [calls,setCalls]=useState('0');
  const [busy,setBusy]=useState(false);
  const [question,setQuestion]=useState<StaffQuestion|null>(null);
  const [version,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setError('');setData(undefined);setTickets([]);
    if(!support) return;
    Promise.all([admin?api('/api/admin/overview'):null,api('/api/admin/inbox')]).then(([stats,inbox])=>{
      if(!active) return;
      setTickets(inbox.tickets);
      if(stats) {
        setData(stats);
        const {api:limit=0,...home}=stats.site;
        setSite({announcement:'',featured:[],rollout:100,...home});
        setCalls(String(limit));
      }
    }).catch(err=>{if(active)setError(reason(err,'Dashboard unavailable.'));});
    return ()=>{active=false;};
  },[admin,support,profile?.id,version]);
  // Each part of the page saves its own settings, and what is typed in the other part stays unsaved.
  const saveSite=(body:Partial<Site>)=>change('site',{announcement:'',featured:[],rollout:100,...data!.site,...body});
  async function change(path:string,body:unknown) {
    setBusy(true);
    try {
      await send('/api/admin/'+path,'PATCH',body);
      toast('Saved');
      if(path==='site') setData(now=>now && {...now,site:body as Site});
      if(path==='inbox') {
        const result=await api('/api/admin/inbox');
        setTickets(result.tickets);
      }
    } catch(err) {toast(reason(err,'Update failed.'));}
    finally {setBusy(false);}
  }
  async function moreAccounts() {
    try {
      const page=await api('/api/agents?before='+encodeURIComponent(data!.next!));
      setData(now=>now && {...now,next:page.next,staff:[...now.staff,...page.agents.map((u:{id:string;display_name:string;staff?:string})=>({id:u.id,name:u.display_name,staff:u.staff||'none'}))]});
    } catch(err) {toast(reason(err,'Could not load more accounts.'));}
  }
  if(profile===undefined) return <div className="skeleton block"/>;
  if(!support) return <div className="empty-state"><h1>Dashboard</h1><p>This page requires staff access.</p></div>;
  return <div className="manage-page dashboard">
    <div className="eyebrow">ATLAS · {owner?'OWNER':profile?.staff?.toUpperCase()}</div>
    <h1>Dashboard</h1>
    {admin && <div className="topic-list"><Link className="pill" href="/manage">Moderation</Link><Link className="pill" href="/accounts">Creator accounts</Link></div>}
    {error && <p role="alert">{error} <button className="pill" onClick={()=>refresh(n=>n+1)}>Retry</button></p>}
    {data && <>
      <section><h2>Last 7 full days · UTC</h2>
        <div className="metric-row">{(['users','uploads','views'] as const).map((field,i)=>
          <div key={field}>{['New accounts','Uploads','Recorded views'][i]}<strong>{Object.values(data.days).reduce((n,d)=>n+(d[field]||0),0).toLocaleString()}</strong></div>)}
          <div>Active source files<strong>{size(data.bytes)}</strong></div>
        </div>
        <div className="table-scroll"><table><thead><tr>{['Date','Accounts','Uploads','Views','Source size','AWS cost'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{Object.entries(data.days).map(([date,d])=><tr key={date}><td>{date}</td><td>{d.users}</td><td>{d.uploads}</td><td>{d.views??'—'}</td><td>{size(d.bytes)}</td><td>{d.usd!=null?'$'+d.usd:'—'}</td></tr>)}</tbody></table></div>
        <p className="muted">Accounts, uploads and sizes are counted once a day. Source sizes exclude converted files and previous versions. A dash means no daily record is available. Costs use tagged AWS billing data.</p>
      </section>
      <section className="stack-form"><h2>Home</h2>
        <label>Announcement<input value={site.announcement} maxLength={200} placeholder="Clear to hide the banner" onChange={e=>setSite({...site,announcement:e.target.value})}/></label>
        <h3>Featured videos · {site.featured.length}/6</h3>
        <div className="admin-list">{data.videos.map(v=><label key={v.id}><input type="checkbox" checked={site.featured.includes(v.id)} disabled={site.featured.length>=6 && !site.featured.includes(v.id)}
          onChange={e=>setSite({...site,featured:e.target.checked?[...site.featured,v.id]:site.featured.filter(id=>id!==v.id)})}/>{v.title}</label>)}</div>
        <label>Show featured videos to {site.rollout}% of accounts<input type="range" min={0} max={100} value={site.rollout} onChange={e=>setSite({...site,rollout:Number(e.target.value)})}/></label>
        <small>0% turns the shelf off. Guests see it at 100%.</small>
        <button className="primary-button" disabled={busy} onClick={()=>void saveSite(site)}>Save home settings</button>
      </section>
      <section><form className="stack-form" onSubmit={e=>{e.preventDefault();void saveSite({api:Number(calls)});}}><h2>Developer access</h2>
        <p>Programs and AI agents use ATLAS through the API and MCP with keys of their owners. Each call uses paid AWS services, so this number is the most that all of them can make in a day.</p>
        <label>Calls a day for all programs<input type="number" min={0} max={1000000} step={1} required value={calls} onChange={e=>setCalls(e.target.value)}/></label>
        <small>{Number(calls)?`If all of them are used, we estimate up to $${(Number(calls)*30*0.00003).toFixed(2)} of AWS costs a month, without converting uploaded videos. 0 switches the API and MCP off.`:'The API and MCP are switched off.'}</small>
        <button className="primary-button" disabled={busy}>Save developer settings</button></form>
      </section>
      {admin && <TopicEditor/>}
      {owner && <section><h2>Team access</h2><p>Admins manage Home and accounts. Moderators review content. Support can read and resolve requests.</p>
        <div className="admin-list">{data.staff.map(u=><label key={u.id}>{u.name} · {u.id.slice(0,8)}
          <select disabled={busy} value={u.staff} onChange={e=>{
            const staff=e.target.value;
            setQuestion({title:'Change team access?',text:u.name+' · '+u.id+' → '+staff,yes:'Change access',password:true,
              run:async given=>{await send('/api/admin/staff','PATCH',{id:u.id,staff,...given});toast('Saved');refresh(n=>n+1);}});
          }}>{['none','admin','moderator','support'].map(s=><option key={s}>{s}</option>)}</select></label>)}</div>
        {data.next && <button className="pill" onClick={()=>void moreAccounts()}>Show more</button>}</section>}
    </>}
    <section><h2>Support inbox · {tickets.filter(t=>t.status==='open').length} open</h2>
      {tickets.map(t=><details key={t.id}><summary>{t.category} · {t.status} · {t.email}</summary>
        <small>Reference {t.id}</small><p>{t.detail}</p>
        <button className="pill" disabled={busy} onClick={()=>void change('inbox',{id:t.id,status:t.status==='open'?'closed':'open'})}>{t.status==='open'?'Resolve':'Reopen'}</button>
      </details>)}
    </section>
    <StaffDialog question={question} onClose={()=>setQuestion(null)}/>
  </div>;
}
