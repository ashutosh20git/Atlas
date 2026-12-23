import Link from 'next/link';
import { SearchX } from 'lucide-react';

export function NotFoundMessage({ title, text }: { title: string; text: string }) {
  return <div className="empty-state">
    <div className="empty-icon"><SearchX size={28}/></div>
    <h1>{title}</h1><p>{text}</p>
    <Link className="secondary-button" href="/">Browse videos</Link>
  </div>;
}
