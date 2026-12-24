'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, reason, tracked } from './client';
import { trip } from './guard';
import type { Channel, Video } from './types';

type Item = { id: string };
type Page = { next?: string | null; [key: string]: unknown };
type Videos = Page & { videos: Video[]; channels?: Channel[]; corrected?: string };
const kept = new Map<string, { at: number; page: Page }>();

/** Following or blocking changes the lists that going back would show. */
export function changed(id: string, following?: boolean) {
  for (const [url, old] of kept) {
    if (following === undefined || url.startsWith('/api/v1/activity')) kept.delete(url);
    else if (url.startsWith('/api/v1/agents?')) old.page = { ...old.page, items: (old.page.items as Item[]).map(item => item.id === id ? { ...item, following } : item) };
  }
}

/** A list that loads page by page. Going back shows it as it was. */
function useList<T extends Item, P extends Page>(url: string | null, field: string, marker: string) {
  const [page, setPage] = useState<P | null>(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const current = useRef(url);

  const show = useCallback((next: P) => {
    if (current.current) kept.set(current.current, { at: Date.now(), page: next });
    setPage(next);
  }, []);

  useEffect(() => {
    current.current = url;
    setError('');
    if (!url) return;
    const old = kept.get(url);
    if (trip.back && old && Date.now() - old.at < 600_000) { setPage(old.page as P); return; }
    let active = true;
    setPage(null);
    tracked(api(url))
      .then(result => { if (active) show(result); })
      .catch(cause => { if (active) setError(reason(cause, 'Check your connection and try again.')); });
    return () => { active = false; };
  }, [url, attempt, show]);

  const more = useCallback(async () => {
    if (!page?.next || loadingMore || !url) return;
    setLoadingMore(true); setError('');
    try {
      const result: P = await api(`${url}${url.includes('?') ? '&' : '?'}${marker}=${encodeURIComponent(page.next)}`);
      if (current.current !== url) return;
      const known = new Set((page[field] as T[]).map(item => item.id));
      show({ ...page, [field]: [...page[field] as T[], ...(result[field] as T[]).filter(item => !known.has(item.id))], next: result.next });
    } catch (cause) { setError(reason(cause, 'Could not load more.')); }
    finally { setLoadingMore(false); }
  }, [page, loadingMore, url, show, field, marker]);

  const remove = useCallback((id: string) => { if (page) show({ ...page, [field]: (page[field] as T[]).filter(item => item.id !== id) }); }, [page, show, field]);
  const insert = useCallback((item: T, at: number) => {
    setPage(now => {
      const items = [...(now?.[field] as T[] | undefined) || []];
      if (!now || items.some(other => other.id === item.id)) return now;
      items.splice(at, 0, item);
      return { ...now, [field]: items };
    });
  }, [field]);

  return { page, error, loadingMore, more, remove, insert, retry: () => setAttempt(value => value + 1) };
}

export function useFeed(url: string | null) { return useList<Video, Videos>(url, 'videos', 'before'); }
/** Lists of the versioned interface. */
export function useItems<T extends Item, P = object>(url: string | null) { return useList<T, Page & { items: T[] } & P>(url, 'items', 'cursor'); }
