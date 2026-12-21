import type { Metadata } from 'next';
import './styles.css';
export const metadata:Metadata={title:'ATLAS',description:'A video library for the campus community'};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
