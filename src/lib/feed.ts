'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, reason, tracked } from './client';
import { trip } from './guard';
import type { Channel, Video } from './types';

type Page = { videos: Video[]; next?: string | null; channels?: Channel[]; corrected?: string; [key: string]: unknown };
const kept = new Map<string, { at: number; page: Page }>();

/** A list that loads page by page. Going back shows it as it was. */
export function useFeed(url: string | null) {
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const current = useRef(url);

  const show = useCallback((next: Page) => {
    if (current.current) kept.set(current.current, { at: Date.now(), page: next });
    setPage(next);
  }, []);

  useEffect(() => {
    current.current = url;
    setError('');
    if (!url) return;
    const old = kept.get(url);
    if (trip.back && old && Date.now() - old.at < 600_000) { setPage(old.page); return; }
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
      const result: Page = await api(`${url}${url.includes('?') ? '&' : '?'}before=${encodeURIComponent(page.next)}`);
      if (current.current !== url) return;
      const known = new Set(page.videos.map(video => video.id));
      show({ ...page, videos: [...page.videos, ...result.videos.filter(video => !known.has(video.id))], next: result.next });
    } catch (cause) { setError(reason(cause, 'Could not load more videos.')); }
    finally { setLoadingMore(false); }
  }, [page, loadingMore, url, show]);

  const remove = useCallback((id: string) => { if (page) show({ ...page, videos: page.videos.filter(video => video.id !== id) }); }, [page, show]);
  const insert = useCallback((video: Video, at: number) => {
    setPage(now => {
      if (!now || now.videos.some(item => item.id === video.id)) return now;
      const videos = [...now.videos];
      videos.splice(at, 0, video);
      return { ...now, videos };
    });
  }, []);

  return { page, error, loadingMore, more, remove, insert, retry: () => setAttempt(value => value + 1) };
}
