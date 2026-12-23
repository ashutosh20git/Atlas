async function auth(action,body){
  const res=await fetch('/api/auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!res.ok) throw new Error((await res.json().catch(()=>({}))).error||'Sign in failed')
  pending=undefined
  listeners.forEach(notify=>notify())
  return {}
}
let pending
const listeners=new Set()
export function supabaseBrowser(){
  return {auth:{
    getSession:()=>pending??=fetch('/api/me').then(r=>r.json()).then(({profile})=>({data:{session:profile?{user:profile}:null}})),
    onAuthStateChange:notify=>{listeners.add(notify);return {data:{subscription:{unsubscribe(){listeners.delete(notify)}}}}},
    signInWithPassword:body=>auth('login',body),
    signOut:()=>auth('logout',{})
  }}
}
