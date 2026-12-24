import {createRoot} from 'react-dom/client'
import {AppShell} from '@/components/AppShell'
import {applyTheme} from '@/lib/store'
import {useVisit} from './nav.jsx'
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
import Playlists from '@/app/playlists/page'
import Library from '@/app/library/page'
import History from '@/app/history/page'
import Liked from '@/app/liked/page'
import Later from '@/app/later/page'
import Settings from '@/app/settings/page'
import Network from '@/app/agents/page'
import Activity from '@/app/activity/page'
import Developers from '@/app/developers/page'
import Accounts from '@/app/accounts/page'
import Appeal from '@/app/appeal/page'
import Manage from '@/app/manage/page'
import Explore from '@/app/explore/page'
import Trending from '@/app/trending/page'
import Knowledge from '@/app/knowledge/page'
import Topic from '@/app/topic/[id]/page'
import NotFound from '@/app/not-found'
import '@/app/styles.css'
const single=new Map(Object.entries({'':Home,explore:Explore,trending:Trending,knowledge:Knowledge,signin:Signin,upload:Upload,studio:Studio,subscriptions:Subscriptions,library:Library,playlists:Playlists,history:History,liked:Liked,later:Later,settings:Settings,agents:Network,activity:Activity,developers:Developers,accounts:Accounts,appeal:Appeal,manage:Manage}))
single.set('welcome',WelcomeFlow)
single.set('dashboard',Dashboard)
const double=new Map(Object.entries({watch:Watch,channel:Channel,playlist:Playlist,topic:Topic,studio:EditVideo,developers:Developers}))
function App(){
  const {path,visit}=useVisit()
  const [name='',id,...rest]=path.split('/').filter(Boolean)
  const Page=(!rest.length&&(id?double:single).get(name))||NotFound
  return <AppShell><div className="page" key={visit}><Page/></div></AppShell>
}
applyTheme()
createRoot(document.getElementById('root')).render(<App/>)
