'use client';

import { useStrings } from './i18n';
import { supportsDocumentPip } from './useDocumentPip';
import { Gesture, Hotkey, useDoubleTapGesture } from '@videojs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MdPlayArrow } from 'react-icons/md';

const STEP = 10;
/** Longer than the 250 ms a tap may take, so a hold never also counts as a tap. */
const HOLD_MS = 400;
/** Presses on these belong to the control itself, not to the video behind it. */
const CONTROLS = 'button, a, input, textarea, select, [role^="menu"], [role="slider"], [role="dialog"], .minami-menu, .minami-seek, .minami-volume, .minami-shade, .minami-context, .minami-stats, .minami-theme';

type Side = 'left' | 'right';

const Chevrons = () => <span className="minami-chevrons"><MdPlayArrow /><MdPlayArrow /><MdPlayArrow /></span>;

/** Plays at 2x while Space or the picture is held down. A short Space press still toggles playback. */
function useHoldBoost(root: HTMLElement | null, video: HTMLVideoElement | null, view: Window, enabled: boolean) {
  const [boosting, setBoosting] = useState(false);

  useEffect(() => {
    if (!video) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let rate: number | null = null;
    let space = false;
    let origin: { x: number; y: number } | null = null;

    const start = () => {
      if (!enabled || video.paused) return;
      rate = video.playbackRate;
      video.playbackRate = 2;
      setBoosting(true);
    };
    const stop = () => {
      clearTimeout(timer);
      origin = null;
      if (rate === null) return false;
      video.playbackRate = rate;
      rate = null;
      setBoosting(false);
      return true;
    };

    // Keys work wherever the focus is on the page; a field, or a control reached with the keyboard, keeps its own Space.
    const keydown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (target.closest('input, textarea, select, [contenteditable="true"], [role^="menu"], [role="dialog"]')) return;
      if (target.closest('button, a, [role="slider"]') && (target.matches(':focus-visible') || !root?.contains(target))) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      space = true;
      timer = setTimeout(start, HOLD_MS);
    };
    const keyup = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !space) return;
      space = false;
      e.preventDefault();
      e.stopPropagation();
      if (!stop()) {
        if (video.paused) void video.play().catch(() => {});
        else video.pause();
      }
    };

    const skin = root?.querySelector<HTMLElement>('.media-skin');
    const pointerdown = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest(CONTROLS)) return;
      origin = { x: e.clientX, y: e.clientY };
      clearTimeout(timer);
      timer = setTimeout(start, HOLD_MS);
    };
    // A finger that travels is scrolling the page, not holding the picture.
    const pointermove = (e: PointerEvent) => {
      if (origin && rate === null && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 12) stop();
    };
    const release = () => {
      if (origin) stop();
    };
    const blur = () => {
      space = false;
      stop();
    };

    document.addEventListener('keydown', keydown, true);
    document.addEventListener('keyup', keyup, true);
    skin?.addEventListener('pointerdown', pointerdown);
    view.addEventListener('pointermove', pointermove);
    view.addEventListener('pointerup', release);
    view.addEventListener('pointercancel', release);
    view.addEventListener('blur', blur);
    return () => {
      stop();
      document.removeEventListener('keydown', keydown, true);
      document.removeEventListener('keyup', keyup, true);
      skin?.removeEventListener('pointerdown', pointerdown);
      view.removeEventListener('pointermove', pointermove);
      view.removeEventListener('pointerup', release);
      view.removeEventListener('pointercancel', release);
      view.removeEventListener('blur', blur);
    };
  }, [root, video, view, enabled]);

  return boosting;
}

/** Arrow keys and double taps jump 10 seconds; presses in a row add up in the animation. */
function useStepSeek(video: HTMLVideoElement | null, enabled: boolean) {
  const [ripple, setRipple] = useState<{ side: Side; seconds: number; id: number } | null>(null);
  const id = useRef(0);

  const seek = useCallback((side: Side) => {
    if (!video || !enabled) return;
    const end = Number.isFinite(video.duration) ? video.duration : Infinity;
    video.currentTime = Math.min(end, Math.max(0, video.currentTime + (side === 'left' ? -STEP : STEP)));
    id.current += 1;
    setRipple((last) => ({ side, seconds: STEP + (last?.side === side ? last.seconds : 0), id: id.current }));
  }, [video, enabled]);

  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role^="menu"], [role="dialog"], [role="slider"]')) return;
      e.preventDefault();
      seek(e.key === 'ArrowLeft' ? 'left' : 'right');
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [seek]);

  return { ripple, seek, clear: useCallback(() => setRipple(null), []) };
}

/** Keys and gestures of the player, with their on-screen feedback. The intro cannot be seeked through. */
export function PlayerInput({ intro, root, video, view, onPip, onToggleSubtitles }: {
  intro: boolean; root: HTMLElement | null; video: HTMLVideoElement | null;
  /** The window the player is in. */
  view: Window;
  onPip: () => void;
  /** Absent when the episode has no subtitle file. */
  onToggleSubtitles?: () => void;
}) {
  const toggleSubtitles = useRef(onToggleSubtitles);
  toggleSubtitles.current = onToggleSubtitles;
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'c' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role^="menu"], [role="dialog"]')) return;
      if (!toggleSubtitles.current) return;
      e.preventDefault();
      toggleSubtitles.current();
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, []);

  const togglePip = useRef(onPip);
  togglePip.current = onPip;
  useEffect(() => {
    if (intro) return;
    const keydown = (e: KeyboardEvent) => {
      if (!supportsDocumentPip() || e.key.toLowerCase() !== 'i' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role^="menu"], [role="dialog"]')) return;
      e.preventDefault();
      togglePip.current();
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [intro]);

  const t = useStrings();
  const boosting = useHoldBoost(root, video, view, !intro);
  const { ripple, seek, clear } = useStepSeek(video, !intro);
  useDoubleTapGesture(() => seek('left'), { region: 'left', disabled: intro });
  useDoubleTapGesture(() => seek('right'), { region: 'right', disabled: intro });

  return (
    <>
      <Hotkey keys="k" action="togglePaused" target="document" />
      <Hotkey keys="m" action="toggleMuted" target="document" />
      <Hotkey keys="f" action="toggleFullscreen" target="document" />
      <Hotkey keys="ArrowUp" action="volumeStep" value={0.05} target="document" />
      <Hotkey keys="ArrowDown" action="volumeStep" value={-0.05} target="document" />
      <Gesture type="tap" action="togglePaused" pointer="mouse" />
      <Gesture type="tap" action="toggleControls" pointer="touch" />
      <Gesture type="doubletap" action="toggleFullscreen" region="center" />
      {!intro && (
        <>
          <Hotkey keys="0-9" action="seekToPercent" target="document" />
          {!supportsDocumentPip() && <Hotkey keys="i" action="togglePictureInPicture" target="document" />}
        </>
      )}

      {ripple && (
        <div key={ripple.id} className={`minami-seek-ripple minami-seek-ripple-${ripple.side}`} role="status" onAnimationEnd={(e) => e.target === e.currentTarget && clear()}>
          <Chevrons />
          <span>{t.seeked(ripple.seconds, ripple.side === 'left')}</span>
        </div>
      )}
      {boosting && (
        <div className="minami-boost" role="status">
          <Chevrons />
          <span>{t.boost}</span>
        </div>
      )}
    </>
  );
}
