import type { Video } from './types';

const STORAGE_KEY = 'atlas.video.notifications.v1';

export function readSeenVideos(videos: Video[]): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) {
      const initial = videos.map(video => video.id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string').slice(-500) : [];
  } catch {
    return [];
  }
}

export function markVideosSeen(current: string[], ids: string[]): string[] {
  const next = Array.from(new Set([...current, ...ids])).slice(-500);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* Storage can be unavailable. */ }
  return next;
}
