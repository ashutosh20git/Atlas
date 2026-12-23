'use client';
import { useEffect, useRef, useState } from 'react';
import { EllipsisVertical, Maximize, Pause, Play, Volume2, VolumeX } from 'lucide-react';

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

type Props = {
  url: string;
  qualities: Record<string,string>;
  onPlay: () => void;
  onPause: () => void;
  onEnded: () => void;
};

export function VideoPlayer({ url, qualities, onPlay, onPause, onEnded }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const restore = useRef<{time:number; playing:boolean} | null>(null);
  const [src, setSrc] = useState(url);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  const [idle, setIdle] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function reveal() {
    setIdle(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIdle(true), 3000);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  function play() {
    setError('');
    void video.current!.play().catch(err => {
      if (err.name !== 'AbortError') setError('Unable to play. Try another quality or reload.');
    });
  }
  function toggle() {
    setOpen(false);
    if (video.current!.paused) play();
    else video.current!.pause();
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (document.fullscreenEnabled) void wrap.current?.requestFullscreen();
    else (video.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.();
  }
  return <div className="player-wrap atlas-player" ref={wrap} onPointerMove={reveal} onPointerDown={reveal} onFocus={reveal} onKeyDown={event => {
    if (event.key === 'Escape') setOpen(false);
  }}>
    <video ref={video} src={src} playsInline preload="metadata" onClick={toggle}
      onContextMenu={event => event.preventDefault()}
      onPlay={() => { reveal(); setPlaying(true); onPlay(); }}
      onPause={() => { setPlaying(false); onPause(); }} onEnded={onEnded}
      onError={() => setError('Video unavailable. Try another quality or reload.')}
      onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
      onLoadedMetadata={event => {
        const el = event.currentTarget;
        setDuration(el.duration);
        el.playbackRate = speed;
        if (restore.current) {
          el.currentTime = Math.min(restore.current.time, el.duration);
          if (restore.current.playing) play();
          restore.current = null;
        }
      }}/>
    {error ? <span role="alert">{error}</span> : !playing && !open &&
      <button className="center-play" aria-label="Play video" onClick={toggle}><Play fill="currentColor"/></button>}
    <div className={'player-controls' + (idle && playing && !open ? ' idle' : '')}>
      <input className="timeline" type="range" aria-label="Seek" min="0" max={duration} step="0.1" value={time}
        onChange={event => { video.current!.currentTime = Number(event.target.value); }}/>
      <button onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause/> : <Play/>}</button>
      <button aria-label={volume ? 'Mute' : 'Unmute'} onClick={() => {
        const el = video.current!;
        el.muted = !!volume;
        if (!el.volume) el.volume = 1;
        setVolume(el.muted ? 0 : el.volume);
      }}>{volume ? <Volume2/> : <VolumeX/>}</button>
      <input className="volume" type="range" aria-label="Volume" min="0" max="1" step=".05" value={volume}
        onChange={event => {
          const el = video.current!;
          el.muted = false;
          el.volume = Number(event.target.value);
          setVolume(el.volume);
        }}/>
      <span>{clock(time)} / {clock(duration)}</span>
      <div className="settings-anchor" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
        <button aria-label="Playback settings" title="Playback settings" aria-expanded={open}
          onClick={() => setOpen(!open)}><EllipsisVertical/></button>
        {open && <div className="playback-settings">
          <label>Playback speed<select value={speed} onChange={event => {
            video.current!.playbackRate = Number(event.target.value);
            setSpeed(Number(event.target.value));
          }}>{[0.25,0.5,0.75,1,1.25,1.5,1.75,2].map(rate =>
            <option key={rate} value={rate}>{rate === 1 ? 'Normal' : rate + '×'}</option>)}</select></label>
          {!!Object.keys(qualities).length && <label>Quality<select value={src} onChange={event => {
            const el = video.current!;
            if (!restore.current) onPause();
            restore.current ??= { time: el.currentTime, playing: !el.paused };
            setError('');
            setSrc(event.target.value);
          }}>{Object.entries(qualities).map(([height,source]) =>
            <option key={height} value={source}>{height}p</option>)}</select></label>}
        </div>}
      </div>
      <button aria-label="Toggle fullscreen" onClick={fullscreen}><Maximize/></button>
    </div>
  </div>;
}
