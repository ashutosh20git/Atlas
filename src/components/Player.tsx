'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Captions, ChevronLeft, ChevronRight, Gauge, Maximize, Minimize, MoreVertical, Pause, PictureInPicture2, Play, RectangleHorizontal, RotateCcw, RotateCw, Settings2, SkipForward, StepForward, Volume2, VolumeX, X } from 'lucide-react';
import { live, playLinks, send, type PlayLinks } from '@/lib/client';
import { readCaptions } from '@/lib/captions';
import { clock, type Chapter } from '@/lib/format';
import { load, markSeen, save } from '@/lib/store';
import type { Video } from '@/lib/types';
import { usePresence } from './ui';

export type PlayerHandle = { seek: (time: number) => void; time: () => number };
type Quality = 'auto' | '720' | '480';
const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function slowConnection() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection;
  return !!connection && (!!connection.saveData || /2g|3g/.test(connection.effectiveType || '') || (connection.downlink || 10) < 2);
}

export function Player({ video, start = 0, resumed = false, autoplay = false, next, onNext, chapters, theatre, onTheatre, signedIn, ref }: {
  video: Video; start?: number; resumed?: boolean; autoplay?: boolean; next?: Video | null; onNext: () => void; chapters: Chapter[];
  theatre: boolean; onTheatre: () => void; signedIn: boolean; ref?: Ref<PlayerHandle>;
}) {
  const media = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [links, setLinks] = useState<PlayLinks | null>(null);
  const [quality, setQuality] = useState<Quality>('auto');
  const [level, setLevel] = useState('720');
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(start);
  const [duration, setDuration] = useState(video.duration_s || 0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false);
  const [menu, setMenu] = useState<'' | 'main' | 'quality' | 'speed'>('');
  const [hint, setHint] = useState<{ at: number; x: number } | null>(null);
  const [flash, setFlash] = useState<{ id: number; kind: 'play' | 'pause' | 'back' | 'forward'; text?: string } | null>(null);
  const [failed, setFailed] = useState('');
  const [ended, setEnded] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [countdown, setCountdown] = useState(false);
  const [hasCaptions, setHasCaptions] = useState(false);
  const [captions, setCaptions] = useState(false);
  const [mini, setMini] = useState(false);
  const [showResume, setShowResume] = useState(resumed);
  const menuShown = usePresence(!!menu, 120);
  const lastMenu = useRef<'main' | 'quality' | 'speed'>('main');
  if (menu) lastMenu.current = menu;

  const jump = useRef<{ at: number; play: boolean } | null>({ at: start, play: autoplay });
  const watchedFor = useRef(0);
  const unsent = useRef(0);
  const counted = useRef(false);
  const retries = useRef(0);
  const closedMini = useRef(false);
  const drag = useRef(false);
  const tap = useRef<{ at: number; x: number; timer?: number }>({ at: 0, x: 0 });
  const pointer = useRef('mouse');
  const idleTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setQuality(load<Quality>('quality', 'auto'));
    setSpeed(load('speed', 1));
    setVolume(load('volume', 1));
    setMuted(load('muted', false));
    setAutoNext(load('autoplay', true));
    setCaptions(load('captions', true));
    const saved = load<Quality>('quality', 'auto');
    setLevel(saved === 'auto' ? (slowConnection() ? '480' : '720') : saved);
    let active = true;
    playLinks(video.id).then(value => { if (active) setLinks(value); }).catch(() => { if (active) setFailed('This video did not load.'); });
    return () => { active = false; };
  }, [video.id]);

  const options = Object.keys(links?.urls || {}).sort((a, b) => Number(b) - Number(a));
  const src = links ? links.urls?.[level] || links.url : undefined;

  /** Keep the place and the play state while the source changes. */
  const hold = useCallback(() => {
    const element = media.current;
    if (element) jump.current = { at: element.currentTime || jump.current?.at || 0, play: element.readyState ? !element.paused : !!jump.current?.play };
  }, []);
  function chooseQuality(value: Quality) {
    setQuality(value); save('quality', value); setMenu('');
    const to = value === 'auto' ? (slowConnection() ? '480' : '720') : value;
    if (to !== level) { hold(); setLevel(to); }
  }

  const report = useCallback(() => {
    const element = media.current;
    if (!element || !live || !watchedFor.current) return;
    const at = Math.floor(element.currentTime);
    if (signedIn) {
      const watched = unsent.current;
      unsent.current = 0;
      send(`/api/videos/${video.id}/progress`, 'POST', { position: at, watched }).catch(() => {});
    } else {
      const positions = load<Record<string, number>>('positions', {});
      delete positions[video.id];
      save('positions', Object.fromEntries(Object.entries({ ...positions, [video.id]: at }).slice(-50)));
    }
  }, [signedIn, video.id]);
  const reportRef = useRef(report);
  reportRef.current = report;

  function countView() {
    if (counted.current) return;
    counted.current = true;
    markSeen(video.id);
    void fetch(`/api/videos/${video.id}/view`, { method: 'POST', ...(links?.ticket ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket: links.ticket }) } : {}) }).catch(() => {});
  }
  useEffect(() => {
    // Play can be pressed before the links are here. The seconds start with the video, and the view then has its ticket.
    if (!playing || !src) return;
    const timer = window.setInterval(() => {
      watchedFor.current++; unsent.current++;
      if (watchedFor.current >= 10) countView();
      if (unsent.current >= 15) reportRef.current();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, src]);
  useEffect(() => {
    const leave = () => { if (unsent.current) reportRef.current(); };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); };
  }, []);

  // Auto drops to 480p when playback keeps stopping to load.
  useEffect(() => {
    if (!waiting || quality !== 'auto' || level !== '720' || !links?.urls?.['480']) return;
    const timer = window.setTimeout(() => { hold(); setLevel('480'); }, 3000);
    return () => window.clearTimeout(timer);
  }, [waiting, quality, level, links, hold]);

  useEffect(() => { if (media.current) { media.current.volume = volume; media.current.muted = muted; } }, [volume, muted, src]);
  useEffect(() => { if (media.current) { media.current.defaultPlaybackRate = speed; media.current.playbackRate = speed; } }, [speed, src]);

  useEffect(() => {
    const element = media.current;
    if (!video.captions_url || !element) return;
    let active = true;
    let track = [...element.textTracks][0];
    fetch(video.captions_url).then(response => response.ok ? response.text() : Promise.reject()).then(text => {
      const cues = readCaptions(text);
      if (!active || !cues.length) return;
      track ??= element.addTextTrack('captions', 'Captions', 'en');
      for (const cue of [...track.cues || []]) track.removeCue(cue);
      for (const cue of cues) track.addCue(new VTTCue(cue.start, cue.end, cue.text));
      setHasCaptions(true);
    }).catch(() => {});
    return () => { active = false; };
  }, [video.captions_url]);
  useEffect(() => {
    const track = media.current?.textTracks[0];
    if (track) track.mode = captions && hasCaptions ? 'showing' : 'hidden';
  }, [captions, hasCaptions]);

  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(idleTimer.current), []);

  const seek = useCallback((to: number) => {
    const element = media.current;
    if (!element) return;
    const at = Math.max(0, Math.min(to, element.duration || video.duration_s || 0));
    if (element.readyState) element.currentTime = at; else jump.current = { at, play: !!jump.current?.play };
    setTime(at); setEnded(false); setCountdown(false); setShowResume(false);
  }, [video.duration_s]);
  const play = useCallback(() => { media.current?.play().catch(() => {}); }, []);
  const toggle = useCallback(() => {
    const element = media.current;
    if (!element || failed) return;
    setFlash({ id: Date.now(), kind: element.paused ? 'play' : 'pause' });
    if (element.paused) play(); else element.pause();
    wake();
  }, [failed, play, wake]);
  const skip = useCallback((by: number) => {
    const element = media.current;
    if (!element) return;
    seek(element.currentTime + by);
    setFlash({ id: Date.now(), kind: by < 0 ? 'back' : 'forward', text: `${Math.abs(by)} seconds` });
    wake();
  }, [seek, wake]);
  useImperativeHandle(ref, () => ({ seek: at => { seek(at); play(); wrap.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, time: () => media.current?.currentTime || 0 }), [seek, play]);

  function toggleFull() {
    const element = media.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (box.current?.requestFullscreen) void box.current.requestFullscreen().catch(() => {});
    else element?.webkitEnterFullscreen?.();
  }
  function togglePip() {
    setMenu('');
    if (document.pictureInPictureElement) void document.exitPictureInPicture();
    else void media.current?.requestPictureInPicture?.().catch(() => {});
  }
  function toggleMute() { const to = !(muted || !volume); setMuted(to); save('muted', to); if (!to && !volume) { setVolume(0.5); save('volume', 0.5); } }
  function changeVolume(value: number) { const to = Math.max(0, Math.min(1, value)); setVolume(to); setMuted(!to); save('volume', to); save('muted', !to); }
  function changeSpeed(value: number) { setSpeed(value); save('speed', value); }
  function toggleCaptions() { setCaptions(value => { save('captions', !value); return !value; }); }

  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = event => {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (target.matches('input:not([type=range]), textarea, select, [contenteditable=true]')) return;
    if (menu) {
      // The open menu has the keyboard, so the arrows do not change the volume or the place.
      const items = [...box.current?.querySelectorAll<HTMLElement>('.player-menu button') || []];
      const now = items.indexOf(document.activeElement as HTMLElement);
      const to = { ArrowDown: now + 1, ArrowUp: now < 0 ? -1 : now - 1, Home: 0, End: items.length - 1 }[event.key];
      if (to !== undefined && items.length) { event.preventDefault(); items[(to + items.length) % items.length].focus(); }
      else if (event.key === 'ArrowRight' && items[now]?.matches('.opens')) { event.preventDefault(); items[now].click(); }
      else if (event.key === 'ArrowLeft' && menu !== 'main') { event.preventDefault(); setMenu('main'); }
      else if (event.key === 'Escape') setMenu('');
      return;
    }
    const inside = box.current?.contains(target);
    if (event.key === ' ' && target.closest('button, a, [role=slider]')) return;
    if (/^Arrow(Up|Down)$/.test(event.key) && !(inside && !target.closest('.player-menu, input'))) return;
    if (/^Arrow/.test(event.key) && target.closest('.popover, [role=slider], input')) return;
    const speedAt = speeds.indexOf(speed);
    const actions: Record<string, () => void> = {
      ' ': toggle, k: toggle, j: () => skip(-10), l: () => skip(10), ArrowLeft: () => skip(-5), ArrowRight: () => skip(5),
      ArrowUp: () => changeVolume(volume + 0.05), ArrowDown: () => changeVolume(volume - 0.05),
      f: toggleFull, m: toggleMute, t: onTheatre, i: togglePip, c: () => { if (hasCaptions) toggleCaptions(); },
      '>': () => changeSpeed(speeds[Math.min(speeds.length - 1, speedAt + 1)]), '<': () => changeSpeed(speeds[Math.max(0, speedAt - 1)]),
      Home: () => { if (inside) seek(0); }, End: () => { if (inside) seek(duration); },
    };
    if (/^\d$/.test(event.key)) { event.preventDefault(); seek(duration * Number(event.key) / 10); wake(); return; }
    const action = actions[event.key.length === 1 && /[A-Z]/.test(event.key) ? event.key.toLowerCase() : event.key];
    if (action) { event.preventDefault(); action(); wake(); }
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      const above = entry.boundingClientRect.top < 0;
      if (entry.isIntersecting) { setMini(false); closedMini.current = false; }
      else if (above && !closedMini.current && media.current && !media.current.paused && !document.pictureInPictureElement) setMini(true);
    }, { rootMargin: '-56px 0px 0px 0px' });
    observer.observe(wrap.current!);
    return () => observer.disconnect();
  }, []);

  const wasMenu = useRef(menu);
  useEffect(() => {
    const from = wasMenu.current;
    wasMenu.current = menu;
    if (menu === from) return;
    const panel = box.current?.querySelector<HTMLElement>('.player-menu');
    const more = box.current?.querySelector<HTMLElement>('.player-more');
    if (menu) (panel?.querySelector<HTMLElement>(from === 'quality' || from === 'speed' ? `[data-opens=${from}]` : '[role=menuitemradio][aria-checked=true]') || panel?.querySelector('button'))?.focus({ preventScroll: true });
    else if (panel?.contains(document.activeElement)) more?.focus({ preventScroll: true });
  }, [menu]);
  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => { if (!(event.target as HTMLElement).closest('.player-menu, .player-more')) setMenu(''); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menu]);

  useEffect(() => {
    if (!countdown) return;
    const timer = window.setTimeout(() => { setCountdown(false); onNext(); }, 5000);
    return () => window.clearTimeout(timer);
  }, [countdown, onNext]);
  useEffect(() => {
    if (!showResume) return;
    const timer = window.setTimeout(() => setShowResume(false), 7000);
    return () => window.clearTimeout(timer);
  }, [showResume]);

  async function recover() {
    if (retries.current >= 2) { setFailed('This video cannot play right now.'); return; }
    retries.current++;
    hold();
    try {
      setLinks({ ...await playLinks(video.id, true) });
      setFailed('');
      // The new ticket is too young for the seconds already watched.
      watchedFor.current = 0;
    }
    catch { setFailed('This video did not load.'); }
  }

  function surface(event: React.MouseEvent) {
    if (menu) { setMenu(''); return; }
    if (mini) { closedMini.current = true; wrap.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (pointer.current !== 'touch') { if (event.detail < 2) toggle(); return; }
    const area = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - area.left) / area.width;
    const now = Date.now();
    if (now - tap.current.at < 300 && (x < 0.4 || x > 0.6)) { window.clearTimeout(tap.current.timer); skip(x < 0.4 ? -10 : 10); tap.current.at = now; return; }
    tap.current = { at: now, x, timer: window.setTimeout(() => { if (idle || !playing) wake(); else setIdle(true); }, 250) };
  }

  const at = (clientX: number) => {
    const area = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - area.left) / area.width)) * duration;
  };
  const chapterAt = (value: number) => chapters.findLast(item => item.at <= value)?.title;
  const quiet = idle && playing && !menu && !hint;
  const silent = muted || !volume;
  const shownMenu = menu || lastMenu.current;
  const label = (value: string) => value === 'auto' ? `Auto (${level}p)` : `${value}p`;

  return <div className={`player-wrap ${mini ? 'floating' : ''}`} ref={wrap}>
    <div ref={box} className={`player ${quiet ? 'quiet' : ''} ${mini ? 'mini' : ''} ${full ? 'full' : ''} ${captions && hasCaptions ? 'with-captions' : ''}`} tabIndex={-1} role="region" aria-label="Video player"
      onPointerMove={event => { if (event.pointerType === 'mouse') wake(); }} onPointerDown={event => { pointer.current = event.pointerType; }} onFocus={wake}
      onPointerLeave={event => { if (event.pointerType === 'mouse' && playing) setIdle(true); }}>
      <video ref={media} src={src} poster={video.poster_url || undefined} playsInline preload="metadata" aria-label={video.title}
        onContextMenu={event => event.preventDefault()}
        onLoadedMetadata={event => {
          const element = event.currentTarget;
          setDuration(element.duration || video.duration_s || 0);
          const to = jump.current;
          jump.current = null;
          if (to?.at) element.currentTime = to.at;
          if (to?.play) element.play().catch(() => {});
        }}
        onPlay={() => { setPlaying(true); setStarted(true); setEnded(false); setCountdown(false); wake(); }}
        onPlaying={() => { setWaiting(false); setFailed(''); retries.current = 0; }}
        onPause={event => { setPlaying(false); if (!event.currentTarget.ended) report(); }}
        onWaiting={() => setWaiting(true)} onCanPlay={() => setWaiting(false)}
        onTimeUpdate={event => { if (!drag.current) setTime(event.currentTarget.currentTime); }}
        onProgress={event => { const ranges = event.currentTarget.buffered; for (let i = 0; i < ranges.length; i++) if (ranges.start(i) <= event.currentTarget.currentTime + 0.5) setBuffered(ranges.end(i)); }}
        onEnded={() => { countView(); setPlaying(false); setEnded(true); report(); if (next && autoNext && !mini) setCountdown(true); }}
        onError={() => { if (src) void recover(); }}/>
      <div className="player-surface" onClick={surface} onDoubleClick={() => { if (pointer.current !== 'touch' && !mini) toggleFull(); }}/>
      <div className="player-shade"/>

      {flash && <div className={`player-flash ${flash.kind}`} key={flash.id} onAnimationEnd={() => setFlash(null)}>
        {flash.kind === 'play' ? <Play size={30} fill="currentColor"/> : flash.kind === 'pause' ? <Pause size={30} fill="currentColor"/> : flash.kind === 'back' ? <RotateCcw size={28}/> : <RotateCw size={28}/>}
        {flash.text && <span>{flash.text}</span>}</div>}
      {(waiting || (!links && !failed)) && !ended && <div className="player-spinner" role="status" aria-label="Loading video"/>}
      {!started && links && !failed && !waiting && <button type="button" className="player-big" aria-label="Play video" onClick={toggle}><Play size={34} fill="currentColor"/></button>}
      {failed && <div className="player-message" role="alert"><p>{failed}</p><button type="button" className="secondary-button" onClick={() => { retries.current = 0; setFailed(''); void recover(); }}>Try again</button></div>}
      {showResume && started && <button type="button" className="player-resume" onClick={() => { seek(0); play(); }}><RotateCcw size={15}/> Start over</button>}
      {countdown && next && <div className="player-next" role="dialog" aria-label="Up next">
        <p>Up next</p><strong>{next.title}</strong>
        <button type="button" className="ring" aria-label="Play next video now" onClick={() => { setCountdown(false); onNext(); }}><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="33"/><circle className="run" cx="36" cy="36" r="33" pathLength="1"/></svg><SkipForward size={26} fill="currentColor"/></button>
        <button type="button" className="secondary-button" onClick={() => setCountdown(false)}>Cancel</button>
      </div>}
      {mini && <button type="button" className="mini-close" aria-label="Close small player" onClick={() => { closedMini.current = true; setMini(false); media.current?.pause(); }}><X size={18}/></button>}

      <div className="player-controls">
        <div ref={bar} className="seek" role="slider" tabIndex={0} aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(time)} aria-valuetext={`${clock(time)} of ${clock(duration)}`}
          onKeyDown={event => {
            const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[event.key];
            if (step) { event.preventDefault(); seek(time + step); }
            if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); seek(event.key === 'Home' ? 0 : duration); }
          }}
          onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = true; setTime(at(event.clientX)); }}
          onPointerMove={event => { const value = at(event.clientX); setHint({ at: value, x: value / (duration || 1) }); if (drag.current) setTime(value); }}
          onPointerUp={event => { if (drag.current) { drag.current = false; seek(at(event.clientX)); } if (event.pointerType !== 'mouse') setHint(null); }}
          onPointerCancel={() => { drag.current = false; setHint(null); }} onPointerLeave={() => setHint(null)}>
          <span className="rail"><i className="loaded" style={{ width: `${Math.min(100, buffered / (duration || 1) * 100)}%` }}/><i className="played" style={{ width: `${Math.min(100, time / (duration || 1) * 100)}%` }}/>
            {chapters.slice(1).map(item => <b key={item.at} style={{ left: `${item.at / (duration || 1) * 100}%` }}/>)}</span>
          <i className="knob" style={{ left: `${Math.min(100, time / (duration || 1) * 100)}%` }}/>
          {hint && <span className="seek-hint" style={{ left: `clamp(28px, ${hint.x * 100}%, calc(100% - 28px))` }}>{chapterAt(hint.at) && <em>{chapterAt(hint.at)}</em>}{clock(hint.at)}</span>}
        </div>
        <div className="control-row">
          <button type="button" className="control" onClick={toggle} aria-label={ended ? 'Replay' : playing ? 'Pause' : 'Play'} title={playing ? 'Pause (K)' : 'Play (K)'}>{ended ? <RotateCcw size={21}/> : playing ? <Pause size={22} fill="currentColor"/> : <Play size={22} fill="currentColor"/>}</button>
          {next && <button type="button" className="control next" onClick={onNext} aria-label="Next video" title={`Next: ${next.title}`}><StepForward size={21} fill="currentColor"/></button>}
          <span className="volume"><button type="button" className="control" onClick={toggleMute} aria-label={silent ? 'Unmute' : 'Mute'} title={silent ? 'Unmute (M)' : 'Mute (M)'}>{silent ? <VolumeX size={21}/> : <Volume2 size={21}/>}</button>
            <input type="range" aria-label="Volume" min={0} max={1} step={0.05} value={silent ? 0 : volume} onChange={event => changeVolume(Number(event.target.value))} style={{ '--v': `${(silent ? 0 : volume) * 100}%` } as React.CSSProperties}/></span>
          <span className="time">{clock(time)} / {clock(duration)}</span>
          {chapters.length > 0 && <span className="chapter">{chapterAt(time)}</span>}
          <span className="space"/>
          {hasCaptions && <button type="button" className={`control captions ${captions ? 'on' : ''}`} aria-pressed={captions} onClick={toggleCaptions} aria-label="Captions" title="Captions (C)"><Captions size={21}/></button>}
          <button type="button" className="control theatre" aria-pressed={theatre} onClick={onTheatre} aria-label="Theatre mode" title="Theatre mode (T)"><RectangleHorizontal size={21}/></button>
          <button type="button" className="control" onClick={toggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'} title="Full screen (F)">{full ? <Minimize size={21}/> : <Maximize size={21}/>}</button>
          <button type="button" className={`control player-more ${menu ? 'on' : ''}`} aria-label="Player settings" aria-haspopup="true" aria-expanded={!!menu} onClick={() => setMenu(menu ? '' : 'main')} title="Quality, speed and more"><MoreVertical size={21}/></button>
        </div>
      </div>
      {menuShown.mounted && <div className={`player-menu ${menuShown.closing ? 'closing' : ''}`} role="menu">
        {shownMenu === 'main' && <div className="menu-page">
          {options.length > 0 && <button type="button" role="menuitem" className="opens" data-opens="quality" onClick={() => setMenu('quality')}><Settings2 size={18}/><span>Quality</span><em>{label(quality)}</em><ChevronRight size={17}/></button>}
          <button type="button" role="menuitem" className="opens" data-opens="speed" onClick={() => setMenu('speed')}><Gauge size={18}/><span>Playback speed</span><em>{speed === 1 ? 'Normal' : `${speed}×`}</em><ChevronRight size={17}/></button>
          {hasCaptions && <button type="button" role="menuitemcheckbox" aria-checked={captions} onClick={toggleCaptions}><Captions size={18}/><span>Captions</span><i className="switch"/></button>}
          <button type="button" role="menuitemcheckbox" aria-checked={autoNext} onClick={() => { setAutoNext(!autoNext); save('autoplay', !autoNext); }}><SkipForward size={18}/><span>Autoplay next</span><i className="switch"/></button>
          {typeof document !== 'undefined' && document.pictureInPictureEnabled && <button type="button" role="menuitem" onClick={togglePip}><PictureInPicture2 size={18}/><span>Picture in picture</span></button>}
        </div>}
        {shownMenu === 'quality' && <div className="menu-page sub">
          <button type="button" className="menu-back" onClick={() => setMenu('main')}><ChevronLeft size={18}/> Quality</button>
          {(['auto', ...options] as Quality[]).map(value => <button type="button" role="menuitemradio" aria-checked={quality === value} key={value} onClick={() => chooseQuality(value)}><span className="dot"/>{value === 'auto' ? 'Auto' : `${value}p`}</button>)}
        </div>}
        {shownMenu === 'speed' && <div className="menu-page sub">
          <button type="button" className="menu-back" onClick={() => setMenu('main')}><ChevronLeft size={18}/> Playback speed</button>
          {speeds.map(value => <button type="button" role="menuitemradio" aria-checked={speed === value} key={value} onClick={() => { changeSpeed(value); setMenu(''); }}><span className="dot"/>{value === 1 ? 'Normal' : `${value}×`}</button>)}
        </div>}
      </div>}
    </div>
  </div>;
}
