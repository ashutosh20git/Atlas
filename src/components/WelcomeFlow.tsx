'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { useShell } from './shell-context';
import { Avatar, useTitle } from './ui';
import { api, reason, send } from '@/lib/client';
import type { Channel, Profile } from '@/lib/types';

export function WelcomeFlow() {
  const { profile }=useShell();
  useTitle('Welcome');
  if(profile===undefined) return <div className="skeleton block"/>;
  if(!profile) return <div className="atlas-info"><h1>Welcome to Atlas</h1><p>Choose topics, subscribe to creators and set up your channel.</p>
    <Link className="primary-button" href="/signin?next=%2Fwelcome">Sign in to get started</Link> <Link className="secondary-button" href="/">Explore as guest</Link></div>;
  return <Setup key={profile.id} profile={profile}/>;
}

type Suggestion=Channel & {title:string; subject:string};
function Setup({profile}:{profile:Profile}) {
  const router=useRouter();
  const params=useSearchParams();
  const {loadProfile}=useShell();
  const [step,setStep]=useState(0);
  const [topics,setTopics]=useState((profile.interests||'').split(',').map(x=>x.trim()).filter(Boolean));
  const [channels,setChannels]=useState<Suggestion[]>([]);
  const [following,setFollowing]=useState<string[]>([]);
  const [name,setName]=useState(profile.display_name);
  const [bio,setBio]=useState(profile.bio||'');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const raw=params.get('next')||'/';
  const destination=/^\/(?![\/\\])/.test(raw) && !/^\/(welcome|signin)([/?]|$)/.test(raw) ? raw : '/';
  useEffect(()=>{
    api('/api/welcome').then(data=>setChannels(data.channels)).catch(()=>setError('Channel suggestions are unavailable. You can still finish setup.'));
  },[]);
  const options=[...new Set([...topics,...channels.map(c=>c.subject).filter(Boolean),'Music','Technology','Science','Art','Travel','Gaming','Sports','Education','Cooking','Film'])];
  const toggle=(list:string[],item:string)=>list.includes(item)?list.filter(x=>x!==item):[...list,item];
  async function finish(skip=false) {
    setBusy(true);setError('');
    try {
      if(!skip) {
        await send('/api/me','PATCH',{display_name:name,bio,interests:topics.join(', ')});
        for(const id of following) await send('/api/channels/'+id+'/subscription','POST');
      }
      await send('/api/me','PATCH',{onboarded:true});
      await loadProfile();
      router.replace(destination);
    } catch(err) {setError(reason(err,'Could not save. Try again.'));setBusy(false);}
  }
  return <div className="atlas-info setup">
    <div className="setup-track">{[0,1,2].map(i=><span key={i} className={i<=step?'done':''}/>)}</div>
    <div className="eyebrow">WELCOME TO ATLAS · {step+1} / 3</div>
    <h1>{['What do you like to watch?','Find your first channels','Introduce yourself'][step]}</h1>
    {step===0 && <><p>Pick topics to shape your For you feed. You can edit them later in Settings.</p>
      <div className="topic-list">{options.map(item=><button key={item} className="pill" aria-pressed={topics.includes(item)}
        disabled={!topics.includes(item) && [...topics,item].join(', ').length>300}
        onClick={()=>setTopics(toggle(topics,item))}>{topics.includes(item)?<Check size={16}/>:<Plus size={16}/>}{item}</button>)}</div></>}
    {step===1 && <><p>{channels.length ? 'Choose up to three channels to subscribe to when you finish.' : 'No suggestions yet. You can subscribe from a video later.'}</p>
      {[...channels].sort((a,b)=>Number(topics.includes(b.subject))-Number(topics.includes(a.subject))).map(c=>
        <button key={c.id} className="pick-channel" aria-pressed={following.includes(c.id)} disabled={following.length>=3 && !following.includes(c.id)}
          onClick={()=>setFollowing(toggle(following,c.id))}><Avatar accountId={c.id} name={c.display_name} src={c.avatar_url}/>
          <span><strong>{c.display_name}</strong><small>{c.title}</small></span>{following.includes(c.id)?<Check/>:<Plus/>}</button>)}</>}
    {step===2 && <div className="stack-form"><label>Channel name<input value={name} maxLength={40} onChange={e=>setName(e.target.value)}/></label>
      <label>Public bio (optional)<textarea rows={3} maxLength={1000} value={bio} onChange={e=>setBio(e.target.value)}/></label></div>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="auth-actions">
      {step>0 ? <button className="secondary-button" disabled={busy} onClick={()=>setStep(step-1)}>Back</button> :
        <button className="auth-link" disabled={busy} onClick={()=>void finish(true)}>Skip setup</button>}
      <button className="primary-button" disabled={busy || (step===2 && name.trim().length<2)} onClick={()=>step===2?void finish():setStep(step+1)}>{busy?'Saving…':step===2?'Finish':'Next'}</button>
    </div>
  </div>;
}
