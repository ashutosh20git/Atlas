async function auth(action,body){
  const res=await fetch('/api/auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!res.ok){
    const said=await res.json().catch(()=>({}))
    throw Object.assign(new Error(said.error||'Sign in failed'),{appeal:!!said.appeal})
  }
  changed()
  tabs?.postMessage(action)
  return {}
}
let pending
const listeners=new Set()
function changed(){
  pending=undefined
  listeners.forEach(notify=>notify())
}
// Signing in or out in one tab reaches the others.
const tabs='BroadcastChannel' in window?new BroadcastChannel('atlas:session'):null
if(tabs) tabs.onmessage=changed
addEventListener('atlas:signed-out',changed)
export function supabaseBrowser(){
  return {auth:{
    getSession:()=>pending??=fetch('/api/me').then(r=>r.json()).then(({profile})=>({data:{session:profile?{user:profile}:null}})),
    onAuthStateChange:notify=>{listeners.add(notify);return {data:{subscription:{unsubscribe(){listeners.delete(notify)}}}}},
    signInWithPassword:body=>auth('login',body),
    signOut:()=>auth('logout',{})
  }}
}
