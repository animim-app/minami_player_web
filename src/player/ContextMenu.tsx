'use client';

import { useStrings } from './i18n';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { stopTaps } from './Overlays';
import { flips, type PlayerPrefs, ratios } from './SettingsMenu';

const SPEEDS = [0.5, 0.8, 1, 1.3, 1.5, 2];

interface Props {
  root: HTMLElement | null;
  video: HTMLVideoElement | null;
  ratio: PlayerPrefs['ratio'];
  flip: PlayerPrefs['flip'];
  onPlayer: (patch: Partial<PlayerPrefs>) => void;
  quality?: string;
  /** The window the player is in. */
  view: Window;
}

function Line<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void;
}) {
  return (
    <div className="minami-context-line" role="group" aria-label={label}>
      <span>{label}:</span>
      {options.map(([option, text]) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>{text}</button>
      ))}
    </div>
  );
}

function Meter({ value, max, color }: { value: number; max: number; color: string }) {
  return <span className="minami-stats-bar"><i style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} /></span>;
}

/**
 * Download speed in Mbps, worked out from how fast the buffer grows and the video's bytes per second. The browser's own
 * figure (navigator.connection.downlink) is capped at 10, and a media element does not report what it fetched.
 */
function useDownloadSpeed(video: HTMLVideoElement) {
  const [speed, setSpeed] = useState<number | null>(null);

  useEffect(() => {
    const bytes = () => ((video as any).webkitVideoDecodedByteCount ?? 0) + ((video as any).webkitAudioDecodedByteCount ?? 0);
    const buffered = () => {
      for (let i = 0; i < video.buffered.length; i++) {
        if (video.buffered.start(i) <= video.currentTime && video.currentTime <= video.buffered.end(i)) return video.buffered.end(i);
      }
      return video.currentTime;
    };
    let start = { time: video.currentTime, bytes: bytes() };
    let rate = 0;
    let samples: { at: number; end: number }[] = [];
    const restart = () => {
      start = { time: video.currentTime, bytes: bytes() };
      samples = [];
    };
    const timer = setInterval(() => {
      // Bytes per second of video, measured over what has played since the last seek.
      const played = video.currentTime - start.time;
      if (played > 1 && bytes() > start.bytes) rate = (bytes() - start.bytes) / played;
      samples = [...samples, { at: performance.now(), end: buffered() }].slice(-7);
      const span = (samples[samples.length - 1].at - samples[0].at) / 1000;
      const grown = samples[samples.length - 1].end - samples[0].end;
      if (rate && span >= 1) setSpeed((Math.max(0, grown) / span) * rate * 8 / 1e6);
    }, 500);
    video.addEventListener('seeking', restart);
    return () => {
      clearInterval(timer);
      video.removeEventListener('seeking', restart);
    };
  }, [video]);

  return speed;
}

/** Live playback numbers, in the manner of YouTube's "stats for nerds". */
function Stats({ video, quality, onClose }: { video: HTMLVideoElement; quality?: string; onClose: () => void }) {
  const t = useStrings();
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);

  const frames = video.getVideoPlaybackQuality?.();
  let buffer = 0;
  for (let i = 0; i < video.buffered.length; i++) {
    if (video.buffered.start(i) <= video.currentTime && video.currentTime <= video.buffered.end(i)) {
      buffer = video.buffered.end(i) - video.currentTime;
    }
  }
  const speed = useDownloadSpeed(video);

  return (
    <div className="minami-stats" ref={stopTaps}>
      <button type="button" className="minami-stats-close" onClick={onClose} aria-label={t.closeVideoInfo}>[X]</button>
      <dl>
        <dt>{t.displayFrames}</dt>
        <dd><span>{video.clientWidth}x{video.clientHeight} / {frames ? t.frames(frames.totalVideoFrames, frames.droppedVideoFrames) : '—'}</span></dd>
        <dt>{t.resolution}</dt>
        <dd><span>{video.videoWidth}x{video.videoHeight}{quality ? ` (${quality})` : ''}</span></dd>
        <dt>{t.volumeSpeed}</dt>
        <dd><span>{video.muted ? t.muted : t.percent(Math.round(video.volume * 100))} / {video.playbackRate}x</span></dd>
        <dt>{t.position}</dt>
        <dd><span>{video.currentTime.toFixed(2)} / {(video.duration || 0).toFixed(2)} {t.secondsShort}</span></dd>
        <dt>{t.buffer}</dt>
        <dd><Meter value={buffer} max={60} color="#ffb74d" /><span>{buffer.toFixed(2)} {t.secondsShort}</span></dd>
        <dt>{t.network}</dt>
        <dd>
          {speed === null ? <span>—</span> : <><Meter value={speed} max={50} color="#4db6ac" /><span>{speed.toFixed(1)} Mbps</span></>}
        </dd>
        <dt>{t.date}</dt>
        <dd><span>{new Date().toLocaleString(t.code)}</span></dd>
      </dl>
    </div>
  );
}

/** The right-click menu: ratio, flip, video info. */
export function ContextMenu({ root, video, ratio, flip, onPlayer, quality, view }: Props) {
  const t = useStrings();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [stats, setStats] = useState(false);
  const [, setRate] = useState(1);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const skin = root?.querySelector<HTMLElement>('.media-skin');
    if (!skin) return;
    let touch = false;
    const pointerdown = (e: PointerEvent) => {
      touch = e.pointerType === 'touch';
      if (!menu.current?.contains(e.target as Node)) setAt(null);
    };
    const contextmenu = (e: MouseEvent) => {
      if ((e.target as Element).closest('input, .minami-menu, .minami-shade')) return;
      e.preventDefault();
      // A long press also raises this event; on touch the hold speeds the video up instead.
      if (touch) return;
      const box = skin.getBoundingClientRect();
      setAt({ x: e.clientX - box.left, y: e.clientY - box.top });
    };
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAt(null);
    };
    skin.addEventListener('contextmenu', contextmenu);
    view.document.addEventListener('pointerdown', pointerdown, true);
    document.addEventListener('keydown', keydown);
    return () => {
      skin.removeEventListener('contextmenu', contextmenu);
      view.document.removeEventListener('pointerdown', pointerdown, true);
      document.removeEventListener('keydown', keydown);
    };
  }, [root, view]);

  // Keeps the menu inside the player.
  useLayoutEffect(() => {
    const element = menu.current;
    const box = element?.offsetParent;
    if (!element || !at || !box) return;
    // Fullscreen enlarges the menu with CSS zoom, which scales these offsets as well.
    const zoom = (element as any).currentCSSZoom ?? 1;
    element.style.left = `${Math.max(8, Math.min(at.x / zoom, box.clientWidth / zoom - element.offsetWidth - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(at.y / zoom, box.clientHeight / zoom - element.offsetHeight - 8))}px`;
  }, [at]);

  return (
    <>
      {at && video && (
        <div ref={(element) => { menu.current = element; stopTaps(element); }} className="minami-context" aria-label={t.playerMenu}>
          <Line
            label={t.playbackSpeed} value={video.playbackRate} options={SPEEDS.map((s) => [s, s === 1 ? 'Normal' : String(s)] as const)}
            onChange={(speed) => {
              video.defaultPlaybackRate = speed;
              video.playbackRate = speed;
              setRate(speed);
            }}
          />
          <Line label={t.aspectRatio} value={ratio} options={ratios(t)} onChange={(value) => onPlayer({ ratio: value })} />
          <Line label={t.flip} value={flip} options={flips(t)} onChange={(value) => onPlayer({ flip: value })} />
          <button type="button" className="minami-context-item" onClick={() => { setStats(true); setAt(null); }}>{t.videoInfo}</button>
          <button type="button" className="minami-context-item" onClick={() => setAt(null)}>{t.close}</button>
        </div>
      )}
      {stats && video && <Stats video={video} quality={quality} onClose={() => setStats(false)} />}
    </>
  );
}
