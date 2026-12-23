import {createRoot} from 'react-dom/client'
import Home from '@/app/page'
import Signin from '@/app/signin/page'
import Watch from '@/app/watch/[id]/page'
import Channel from '@/app/channel/[id]/page'
import Upload from '@/app/upload/page'
import Agents from '@/app/agents/page'
import Manage from '@/app/manage/page'
import NotFound from '@/app/not-found'
import '@/app/styles.css'
const [name='',id,...rest]=location.pathname.split('/').filter(Boolean)
const pages=new Map(Object.entries(id?{watch:Watch,channel:Channel}:{'':Home,signin:Signin,upload:Upload,agents:Agents,manage:Manage}))
const Page=(!rest.length&&pages.get(name))||NotFound
createRoot(document.getElementById('root')).render(<Page/>)
