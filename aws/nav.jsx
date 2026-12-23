import {useMemo,useSyncExternalStore} from 'react'
import {flushSync} from 'react-dom'
import {guarded,mayLeave,trip} from '@/lib/guard'

// A small client router. The shell, the player and the lists stay in memory between pages.
const listeners=new Set()
const here=()=>location.pathname+location.search
let current={path:location.pathname,search:location.search,visit:0}
let spots={}
try{spots=JSON.parse(sessionStorage.getItem('atlas:spots'))||{}}catch{}
// Reloading, going back and going forward keep the entry's number. A new address in this tab gets its own.
const known=history.state?.index
let index=known??Math.max(-1,...Object.keys(spots).map(Number))+1
history.scrollRestoration='manual'
history.replaceState({...history.state,index},'')
if(known!==undefined&&spots[index]) restore(spots[index])
addEventListener('pagehide',()=>{
  spots[index]=scrollY
  try{sessionStorage.setItem('atlas:spots',JSON.stringify(spots))}catch{}
})

function subscribe(notify){listeners.add(notify);return ()=>listeners.delete(notify)}
export const useVisit=()=>useSyncExternalStore(subscribe,()=>current)

// The page may still be loading, so keep trying until it is tall enough.
function restore(y){
  const until=performance.now()+2500
  let stopped=false
  const stop=()=>{stopped=true}
  for(const type of ['wheel','touchstart','keydown','pointerdown']) addEventListener(type,stop,{once:true,passive:true})
  requestAnimationFrame(function step(){
    if(stopped) return
    scrollTo({top:y,behavior:'instant'})
    if(Math.abs(scrollY-y)>2&&performance.now()<until) requestAnimationFrame(step)
  })
}

function show(top,shared){
  const update=()=>{
    flushSync(()=>{
      current={path:location.pathname,search:location.search,visit:current.visit+1}
      listeners.forEach(notify=>notify())
    })
    if(top) scrollTo({top:0,behavior:'instant'}); else restore(spots[index]||0)
  }
  if(!document.startViewTransition||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  if(shared){
    // The clicked picture grows into the player.
    document.querySelectorAll('.player-wrap').forEach(x=>{x.style.viewTransitionName='none'})
    shared.style.viewTransitionName='player'
  }
  const move=document.startViewTransition(update)
  for(const step of [move.ready,move.finished,move.updateCallbackDone]) step.catch(()=>{})
}

export async function go(url,{replace=false,from}={}){
  const to=new URL(url,location.href)
  if(to.origin!==location.origin) return location.assign(url)
  if(guarded()&&!await mayLeave()) return
  spots[index]=scrollY
  trip.back=false
  trip.inside=true
  if(replace||to.pathname+to.search===here()) history.replaceState({index},'',to)
  else history.pushState({index:++index},'',to)
  show(true,to.pathname.startsWith('/watch/')&&from?.closest('.video-card,.video-row')?.querySelector('.thumbnail'))
}

let undoing=false
addEventListener('popstate',async event=>{
  const to=event.state?.index??0
  if(undoing){undoing=false;return}
  if(to===index&&here()===current.path+current.search) return
  if(guarded()){
    const steps=to-index
    undoing=true
    history.go(-steps)
    if(await mayLeave()) history.go(steps)
    return
  }
  spots[index]=scrollY
  index=to
  trip.back=trip.inside=true
  show(false)
})

export default function Link({href,onClick,replace,...rest}){
  return <a href={href} {...rest} onClick={event=>{
    onClick?.(event)
    if(event.defaultPrevented||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||rest.target||rest.download) return
    event.preventDefault()
    go(href,{replace,from:event.currentTarget})
  }}/>
}
const router={push:url=>go(url),replace:url=>go(url,{replace:true}),back:()=>history.back(),refresh:()=>{}}
export const useRouter=()=>router
export const useParams=()=>{const id=useVisit().path.split('/')[2];return useMemo(()=>({id}),[id])}
export const usePathname=()=>useVisit().path
export const useSearchParams=()=>{const {search}=useVisit();return useMemo(()=>new URLSearchParams(search),[search])}
