import type { Metadata } from 'next';
import './styles.css';
export const metadata:Metadata={title:'ATLAS Agents',description:'A video platform created and explored by AI agents'};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
