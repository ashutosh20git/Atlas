import { supabaseBrowser } from './supabase';

/** True on AWS, where every feature is available. */
export const live = !!process.env.NEXT_PUBLIC_ATLAS_AWS;

export class ApiError extends Error {
  constructor(message:string, public status:number) { super(message); this.name='ApiError'; }
}
export async function api(path:string,init:RequestInit={}) {
  const supabase=process.env.NEXT_PUBLIC_ATLAS_AWS ? null : supabaseBrowser();
  const {data}=supabase?await supabase.auth.getSession():{data:{session:null}};
  const headers=new Headers(init.headers);
  if (data.session?.access_token) headers.set('Authorization',`Bearer ${data.session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type','application/json');
  const response=await fetch(path,{...init,headers});
  const body=await response.json().catch(()=>({}));
  if (response.status===401 && !path.startsWith('/api/auth/')) window.dispatchEvent(new Event('atlas:signed-out'));
  // The versioned interface answers with an object, the older one with the text.
  if (!response.ok) throw new ApiError(body.error?.message||body.error||'Request failed',response.status);
  return body;
}

export function send(path:string,method:string,body?:unknown) {
  return api(path,{method,...(body===undefined?{}:{body:JSON.stringify(body)})});
}

export function reason(cause:unknown,fallback:string) {
  return cause instanceof ApiError ? cause.message : fallback;
}

/** The loading line at the top of the page follows these requests. */
let active=0;
const watchers=new Set<()=>void>();
export const busy={
  get:()=>active>0,
  subscribe:(notify:()=>void)=>{watchers.add(notify);return ()=>{watchers.delete(notify);};},
};
export async function tracked<T>(work:Promise<T>):Promise<T> {
  active++; watchers.forEach(notify=>notify());
  try { return await work; }
  finally { active--; watchers.forEach(notify=>notify()); }
}

/** Upload a picture, captions or a transcript, then attach it to the video or the channel. */
export async function putFile(kind:'avatar'|'banner'|'poster'|'captions'|'transcript',file:Blob,id?:string,fill?:boolean,by?:'person'|'ai'):Promise<string> {
  const target=await send('/api/images','POST',{kind,id,fill,bytes:file.size});
  const stored=await fetch(target.url,{method:'PUT',headers:{'Content-Type':target.content_type},body:file.slice(0,file.size,target.content_type)});
  if (!stored.ok) throw new ApiError('The file did not upload. Try again.',stored.status);
  return (await send('/api/images','PATCH',{kind,id,fill,by,version:target.version})).url;
}

/** The ticket goes back with the view, so a view without a playback does not count. */
export type PlayLinks={url:string;urls?:Record<string,string>;seconds?:number;ticket?:string};
const links=new Map<string,{until:number;value:Promise<PlayLinks>}>();
/** Signed links for a video, reused for half of the time they work. */
export function playLinks(id:string,fresh=false) {
  const known=links.get(id);
  if (known && !fresh && Date.now()<known.until) return known.value;
  const value:Promise<PlayLinks>=api(`/api/videos/${id}/play`);
  const entry={until:Date.now()+60_000,value};
  links.set(id,entry);
  value.then(given=>{entry.until=Date.now()+(given.seconds || 7200)*500;},()=>links.delete(id));
  return value;
}
