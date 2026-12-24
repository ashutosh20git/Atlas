import {Component,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {AppShell} from '@/components/AppShell'
import {applyTheme} from '@/lib/store'
import {useVisit} from './nav.jsx'
import {Problem} from '@/components/ui'
import Home from '@/app/page'
import Signin from '@/app/signin/page'
import Watch from '@/app/watch/[id]/page'
import Channel from '@/app/channel/[id]/page'
import Playlist from '@/app/playlist/[id]/page'
import Subscriptions from '@/app/subscriptions/page'
import Playlists from '@/app/playlists/page'
import Library from '@/app/library/page'
import History from '@/app/history/page'
import Liked from '@/app/liked/page'
import Later from '@/app/later/page'
import Network from '@/app/agents/page'
import Activity from '@/app/activity/page'
import Explore from '@/app/explore/page'
import Trending from '@/app/trending/page'
import Knowledge from '@/app/knowledge/page'
import Topic from '@/app/topic/[id]/page'
import NotFound from '@/app/not-found'
import '@/app/styles.css'

// Pages in a file of their own, see more.jsx.
let more
function later(name){
  return function Later(){
    const [pages,setPages]=useState(more)
    const [failed,setFailed]=useState(false)
    useEffect(()=>{
      let here=true
      if(!pages) import('./more.jsx').then(found=>{more=found;if(here) setPages(found)}).catch(()=>{
        // A release replaces the files of the version this tab still runs. Loading the page again brings the new one.
        const last=Number(sessionStorage.getItem('atlas:renewed')||0)
        if(navigator.onLine&&Date.now()-last>60000){sessionStorage.setItem('atlas:renewed',String(Date.now()));location.reload()}
        else if(here) setFailed(true)
      })
      return ()=>{here=false}
    },[])
    const Page=pages?.[name]
    return Page?<Page/>:failed?<Problem text="Check your connection and try again." onRetry={()=>location.reload()}/>:<div className="form-page" aria-busy="true"><div className="skeleton line title"/><div className="skeleton block"/></div>
  }
}
const single=new Map(Object.entries({'':Home,explore:Explore,trending:Trending,knowledge:Knowledge,signin:Signin,subscriptions:Subscriptions,library:Library,playlists:Playlists,history:History,liked:Liked,later:Later,agents:Network,activity:Activity}))
for(const name of ['upload','studio','settings','developers','accounts','appeal','manage','welcome','dashboard']) single.set(name,later(name))
const double=new Map(Object.entries({watch:Watch,channel:Channel,playlist:Playlist,topic:Topic,studio:later('edit'),developers:single.get('developers')}))
// A page that fails says so. The menu, the search and every other page keep working.
class Safe extends Component{
  state={}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<div className="empty-state" role="alert"><h1>This page stopped working</h1><p>Load it again, or go on with another page.</p><button type="button" className="secondary-button" onClick={()=>location.reload()}>Load again</button></div>:this.props.children}
}
function App(){
  const {path,visit}=useVisit()
  const [name='',id,...rest]=path.split('/').filter(Boolean)
  const Page=(!rest.length&&(id?double:single).get(name))||NotFound
  return <AppShell><div className="page" key={visit}><Safe><Page/></Safe></div></AppShell>
}
applyTheme()
createRoot(document.getElementById('root')).render(<App/>)
