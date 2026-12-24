import type { Piece } from './knowledge';

export type Cue = { start: number; end: number; text: string };

const time = String.raw`(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})`;
const line = new RegExp(`${time}\\s*-->\\s*${time}`);

/** Cues from a WebVTT or SubRip file. */
export function readCaptions(source: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const rows = block.split('\n');
    const at = rows.findIndex(row => line.test(row));
    if (at < 0) continue;
    const m = line.exec(rows[at])!;
    const value = (i: number) => Number(m[i] || 0) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2]) + Number(m[i + 3].padEnd(3, '0')) / 1000;
    const text = rows.slice(at + 1).join('\n').replace(/<[^>]*>/g, '').trim();
    if (text && value(5) > value(1)) cues.push({ start: value(1), end: value(5), text });
  }
  return cues;
}

/** A transcript in pieces: with times from WebVTT or SubRip, or paragraphs of plain text. */
export function readTranscript(source: string): Piece[] {
  const cues = readCaptions(source);
  if (cues.length) return cues.map(({ start, text }) => ({ start, text }));
  return source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map(text => ({ start: null, text: text.trim() })).filter(piece => piece.text);
}

function stamp(value: number) {
  const ms = Math.round(value * 1000);
  const pad = (n: number, size = 2) => String(n).padStart(size, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
}

export function writeCaptions(cues: Cue[]) {
  return `WEBVTT\n\n${cues.map(cue => `${stamp(cue.start)} --> ${stamp(cue.end)}\n${cue.text}`).join('\n\n')}\n`;
}
