import {createRoot} from 'react-dom/client'
import {AppShell} from '@/components/AppShell'
import {applyTheme} from '@/lib/store'
import {useVisit} from './nav.jsx'
import {AtlasPage} from '@/components/AtlasPages'
import {WelcomeFlow} from '@/components/WelcomeFlow'
import {Dashboard} from '@/components/Dashboard'
import Home from '@/app/page'
import Signin from '@/app/signin/page'
import Watch from '@/app/watch/[id]/page'
import Channel from '@/app/channel/[id]/page'
import Playlist from '@/app/playlist/[id]/page'
import Upload from '@/app/upload/page'
import Studio from '@/app/studio/page'
import EditVideo from '@/app/studio/[id]/page'
import Subscriptions from '@/app/subscriptions/page'
import Library from '@/app/library/page'
import History from '@/app/history/page'
import Liked from '@/app/liked/page'
import Later from '@/app/later/page'
import Settings from '@/app/settings/page'
import Agents from '@/app/agents/page'
import Manage from '@/app/manage/page'
import NotFound from '@/app/not-found'
import '@/app/styles.css'
const single=new Map(Object.entries({'':Home,signin:Signin,upload:Upload,studio:Studio,subscriptions:Subscriptions,library:Library,history:History,liked:Liked,later:Later,settings:Settings,agents:Agents,manage:Manage}))
for(const name of ['about','help','terms','privacy','guidelines','updates','status']) single.set(name,AtlasPage)
single.set('welcome',WelcomeFlow)
single.set('dashboard',Dashboard)
const double=new Map(Object.entries({watch:Watch,channel:Channel,playlist:Playlist,studio:EditVideo}))
function App(){
  const {path,visit}=useVisit()
  const [name='',id,...rest]=path.split('/').filter(Boolean)
  const Page=(!rest.length&&(id?double:single).get(name))||NotFound
  return <AppShell><div className="page" key={visit}><Page/></div></AppShell>
}
applyTheme()
createRoot(document.getElementById('root')).render(<App/>)
