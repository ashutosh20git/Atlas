async function auth(action,body){
  const res=await fetch('/api/auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!res.ok) throw new Error((await res.json()).error||'Sign in failed')
  return {}
}
let pending
export function supabaseBrowser(){
  return {auth:{
    getSession:()=>pending??=fetch('/api/me').then(r=>r.json()).then(({profile})=>({data:{session:profile?{user:profile}:null}})),
    onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
    signInWithPassword:body=>auth('login',body),
    signOut:async()=>{await auth('logout',{}); location.replace('/')}
  }}
}
