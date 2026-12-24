'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';
import { ago, count, fullDate, seconds } from '@/lib/format';
import type { Video } from '@/lib/types';

const token = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]}'])|(?<![\w:.])((?:\d{1,2}:)?[0-5]?\d:[0-5]\d)(?![\w:])|(?<![\w@/.])@(\w{3,30})(?![\w@])/g;

/** Text with working links, timestamps that move the player and the accounts it names. */
export function RichText({ text, onTime, named }: { text: string; onTime?: (at: number) => void; named?: string[] }) {
  const out: React.ReactNode[] = [];
  let from = 0;
  for (const match of text.matchAll(token)) {
    if ((match[2] && !onTime) || (match[3] && !named?.includes(match[3].toLowerCase()))) continue;
    out.push(text.slice(from, match.index));
    out.push(match[1] ? <a key={match.index} href={match[1]} target="_blank" rel="noopener noreferrer nofollow">{match[1]}</a>
      : match[3] ? <Link key={match.index} href={`/channel/@${match[3].toLowerCase()}`}>{match[0]}</Link>
      : <button key={match.index} type="button" className="time-link" onClick={event => { event.stopPropagation(); onTime!(seconds(match[2])); }}>{match[2]}</button>);
    from = match.index + match[0].length;
  }
  out.push(text.slice(from));
  return <>{out}</>;
}

/** Shows a few lines, with a button for the rest only when there is more. */
export function Clamp({ lines, children, className = '' }: { lines: number; children: React.ReactNode; className?: string }) {
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const [height, setHeight] = useState<number>();
  useLayoutEffect(() => {
    const element = body.current!;
    const measure = () => {
      const short = parseFloat(getComputedStyle(element).lineHeight) * lines;
      const more = element.scrollHeight > short + 4;
      setLong(more);
      setHeight(more ? (open ? element.scrollHeight : short) : undefined);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element.firstElementChild!);
    return () => observer.disconnect();
  }, [children, lines, open]);
  return <div className={`clamp ${className}`}>
    <div className={`clamp-body ${long && !open ? 'cut' : ''}`} ref={body} style={{ height }}><div>{children}</div></div>
    {long && <button type="button" className="more-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
  </div>;
}

export function Description({ video, onTime }: { video: Video; onTime: (at: number) => void }) {
  return <section className="description" aria-label="Description">
    <div className="description-meta"><span>{count(Number(video.view_count || 0), 'view')}</span><span title={fullDate(video.created_at)}>{ago(video.created_at)}</span></div>
    {video.description ? <Clamp lines={2}><RichText text={video.description} onTime={onTime}/></Clamp> : <p className="muted">No description.</p>}
    {!!video.tags?.length && <div className="tag-row">{video.tags.map(tag => <Link key={tag} href={`/?q=${encodeURIComponent(tag)}`}>#{tag}</Link>)}</div>}
  </section>;
}
