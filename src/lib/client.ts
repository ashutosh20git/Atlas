import { supabaseBrowser } from './supabase';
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
  if (!response.ok) throw new ApiError(body.error||'Request failed',response.status);
  return body;
}
