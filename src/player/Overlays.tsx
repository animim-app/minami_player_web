'use client';

import { useStrings } from './i18n';
import CircularProgress from '@mui/material/CircularProgress';
import { BufferingIndicator } from '@videojs/react';
import { useEffect, useState } from 'react';
import { MdClose, MdMusicNote, MdPause, MdPlayArrow } from 'react-icons/md';
import { SiSpotify, SiYoutubemusic } from 'react-icons/si';

/** Keeps a click on an overlay from also reaching the player's tap gestures, which listen on the container. */
export function stopTaps(element: HTMLElement | null) {
  if (!element) return;
  for (const type of ['pointerdown', 'pointerup', 'dblclick']) element.addEventListener(type, stop);
}
const stop = (event: Event) => event.stopPropagation();

/** A play or pause mark that shows in the middle for a moment. */
export function PlayFlash({ video }: { video: HTMLVideoElement | null }) {
  const [flash, setFlash] = useState<{ playing: boolean; id: number } | null>(null);

  useEffect(() => {
    if (!video) return;
    let id = 0;
    const show = () => {
      // Loading, seeking and the end of the video pause the element too; none of those is the viewer pausing.
      if (video.readyState < 2 || video.seeking || video.ended) return;
      setFlash({ playing: !video.paused, id: ++id });
    };
    video.addEventListener('play', show);
    video.addEventListener('pause', show);
    return () => {
      video.removeEventListener('play', show);
      video.removeEventListener('pause', show);
    };
  }, [video]);

  if (!flash) return null;
  return (
    <div key={flash.id} className="minami-flash" aria-hidden="true" onAnimationEnd={() => setFlash(null)}>
      {flash.playing ? <MdPlayArrow /> : <MdPause />}
    </div>
  );
}

/** The loading pill. */
export function Loading() {
  const t = useStrings();
  return (
    <BufferingIndicator className="minami-loading">
      <CircularProgress size={18} thickness={5} className="minami-spinner" />
      <span>{t.loading}</span>
    </BufferingIndicator>
  );
}

export interface ThemeSong {
  title: string;
  artist?: string;
  coverUrl?: string;
  spotifyUrl?: string;
  youtubeMusicUrl?: string;
}

/** True once what `key` names has been on screen long enough. */
export function useFaded(key: unknown) {
  const [faded, setFaded] = useState(false);

  useEffect(() => {
    setFaded(false);
    const timer = setTimeout(() => setFaded(true), 8000);
    return () => clearTimeout(timer);
  }, [key]);

  return faded;
}

/** Song card for the opening or ending. It fades after a few seconds and returns with the controls. */
export function ThemeCard({ song, onClose }: { song: ThemeSong; onClose: () => void }) {
  const t = useStrings();
  const faded = useFaded(song);

  return (
    <div className={`minami-theme${faded ? ' minami-faded' : ''}`} ref={stopTaps}>
      {song.coverUrl
        ? <img className="minami-theme-cover" src={song.coverUrl} alt="" />
        : <span className="minami-theme-cover"><MdMusicNote /></span>}
      <span className="minami-theme-text">
        <b>{song.title}</b>
        {song.artist && <small>{song.artist}</small>}
      </span>
      {song.spotifyUrl && <a className="minami-theme-link minami-spotify" href={song.spotifyUrl} target="_blank" rel="noopener noreferrer" aria-label={t.openSpotify}><SiSpotify /></a>}
      {song.youtubeMusicUrl && <a className="minami-theme-link minami-ytmusic" href={song.youtubeMusicUrl} target="_blank" rel="noopener noreferrer" aria-label={t.openYoutubeMusic}><SiYoutubemusic /></a>}
      <button type="button" className="minami-theme-link" onClick={onClose} aria-label={t.close}><MdClose /></button>
    </div>
  );
}
