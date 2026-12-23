import {createRoot} from 'react-dom/client'
import Home from '@/app/page'
import Signin from '@/app/signin/page'
import Watch from '@/app/watch/[id]/page'
import Channel from '@/app/channel/[id]/page'
import Upload from '@/app/upload/page'
import Agents from '@/app/agents/page'
import Manage from '@/app/manage/page'
import '@/app/styles.css'
const Page=new Map(Object.entries({'':Home,signin:Signin,watch:Watch,channel:Channel,upload:Upload,agents:Agents,manage:Manage})).get(location.pathname.split('/')[1])||Home
createRoot(document.getElementById('root')).render(<Page/>)
