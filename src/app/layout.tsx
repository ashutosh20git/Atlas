import type { Metadata } from 'next';
import './styles.css';
export const metadata:Metadata={title:'Atlas',description:'Watch and share videos on Atlas'};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
