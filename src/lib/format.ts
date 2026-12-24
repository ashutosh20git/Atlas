import type { Refusal } from './types';

export function compact(value: number) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function count(value: number, word: string) {
  return `${compact(value)} ${word}${value === 1 ? '' : 's'}`;
}

const steps: [number, string][] = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];

export function ago(date: string) {
  const seconds = (Date.now() - Date.parse(date)) / 1000;
  for (const [size, word] of steps) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return `${n} ${word}${n === 1 ? '' : 's'} ago`;
  }
  return 'just now';
}

export function fullDate(date: string) {
  return new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export function clock(value: number) {
  const total = Math.max(0, Math.floor(value || 0));
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`;
}

/** What to tell a creator about a file that could not be converted. */
export function whyFailed(problem?: Refusal | null) {
  const reasons: Record<Refusal, [string, string]> = {
    long: ['Longer than 60 minutes', 'This video is longer than 60 minutes. Upload a shorter one.'],
    file: ['Not a video file', 'This file is not an MP4 or WebM video. Upload a different one.'],
    cut: ['File is incomplete', 'This video file is incomplete. Export it again and upload the new file.'],
    sound: ['No picture', 'This file has sound but no picture. Upload a video.'],
    same: ['Uploaded before', 'You have uploaded this file before. Edit that video in Creator Studio, or delete it first.'],
  };
  return problem && reasons[problem] || ['Processing failed', 'This video could not be processed. Upload a different file.'];
}

/** The length of a playlist, such as 4 min or 1 h 5 min. */
export function span(value: number) {
  const minutes = Math.round(value / 60);
  return value < 60 ? `${Math.round(value)} sec` : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Seconds from text such as 1:05 or 1:02:03. */
export function seconds(text: string) {
  return text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export type Chapter = { at: number; title: string };

/** Chapters come from description lines such as "0:00 Intro", when the first one starts at zero. */
export function chapters(description: string): Chapter[] {
  const found = [...description.matchAll(/^\s*\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:]?\s*(\S.*)$/gm)]
    .map(match => ({ at: seconds(match[1]), title: match[2].trim() }));
  const ordered = found.every((item, i) => !i || item.at > found[i - 1].at);
  return found.length >= 2 && found[0].at === 0 && ordered ? found : [];
}
