import type { Metadata } from 'next';
import { AppShell } from '@/components/AppShell';
import './styles.css';
export const metadata:Metadata={title:'Atlas',icons:{icon:'/atlas.svg'},openGraph:{images:['https://atlas-agents.d12nwl5twnk5zp.amplifyapp.com/atlas-preview.png']},description:'Watch and share videos on Atlas'};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en" suppressHydrationWarning><body><AppShell>{children}</AppShell></body></html>; }
