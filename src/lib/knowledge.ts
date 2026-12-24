'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, reason } from './client';
import type { Topic } from './types';

/** The topics are the same on every page, so one visit asks for them once. */
let asked: Promise<Topic[]> | null = null;
export function useTopics(wanted = true) {
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [error, setError] = useState('');
  const read = useCallback(() => {
    if (!wanted) return;
    setError('');
    asked ||= api('/api/v1/topics').then(data => data.items);
    asked.then(setTopics).catch(cause => { asked = null; setError(reason(cause, 'Check your connection and try again.')); });
  }, [wanted]);
  useEffect(read, [read]);
  return { topics, error, read };
}
export function forgetTopics() { asked = null; }

export const levels = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;
export const kindNames = { playlist: 'Playlist', collection: 'Collection', path: 'Learning path' } as const;

export type Piece = { start: number | null; text: string };
