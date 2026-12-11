'use client';

import { useStrings } from './i18n';
import IconButton, { type IconButtonProps } from '@mui/material/IconButton';
import Slider from '@mui/material/Slider';
import {
  Controls, FullscreenButton, PiPButton, PlayButton, Time, TimeSlider,
  selectFullscreen, selectPlayback, selectTime, selectVolume, usePlayer,
} from '@videojs/react';
import { type ReactNode, useEffect, useState } from 'react';
import {
  MdCameraAlt, MdFullscreen, MdFullscreenExit, MdGroups, MdPause, MdPictureInPictureAlt, MdPlayArrow,
  MdReplay, MdVolumeOff, MdVolumeUp,
} from 'react-icons/md';

import { SeekPreview } from './SeekPreview';
import { supportsDocumentPip } from './useDocumentPip';

export interface EpisodeInfo {
  title: string;
  subtitle?: string;
  fansub?: { name: string; translators?: string; avatar?: string };
}

const Button = ({ className = '', ...props }: IconButtonProps) => (
  <IconButton {...props} color="inherit" className={`minami-btn ${className}`} />
);

/** The theme-song chapters (opening, ending) are drawn in their own colour on the seek bar. */
function SeekBar({ previewUrl, cors }: { previewUrl?: string; cors: boolean }) {
  const duration = usePlayer(selectTime)?.duration ?? 0;
  // Null until the pointer first visits the bar, so the preview video is not downloaded before it is wanted.
  const [hover, setHover] = useState<number | null>(null);

  return (
    <TimeSlider.Root
      className="minami-seek"
      onPointerMove={(e) => {
        const bar = e.currentTarget.getBoundingClientRect();
        setHover(Math.min(1, Math.max(0, (e.clientX - bar.left) / bar.width)) * duration);
      }}
    >
      <TimeSlider.Chapters
        className="minami-seek-chapters"
        renderChapter={(props, state) => (
          <div {...props} className={`minami-seek-chapter${state.cue?.text.startsWith('♪') ? ' minami-seek-theme' : ''}`}>
            <TimeSlider.Track className="minami-seek-track">
              <TimeSlider.Buffer className="minami-seek-buffer" />
              <TimeSlider.Fill className="minami-seek-fill" />
            </TimeSlider.Track>
          </div>
        )}
      />
      <TimeSlider.Thumb className="minami-seek-thumb" />
      <TimeSlider.Preview className={`minami-seek-preview${previewUrl ? ' minami-seek-preview-wide' : ''}`}>
        {previewUrl && hover !== null && <SeekPreview url={previewUrl} time={hover} cors={cors} />}
        <TimeSlider.ChapterTitle className="minami-seek-preview-title" />
        <TimeSlider.Value className="minami-seek-preview-time" type="pointer" />
      </TimeSlider.Preview>
    </TimeSlider.Root>
  );
}

function Volume() {
  const t = useStrings();
  const volume = usePlayer(selectVolume);
  if (!volume) return null;
  const off = volume.muted || volume.volume === 0;
  return (
    <div className="minami-volume">
      <Button aria-label={off ? t.unmute : t.mute} onClick={() => volume.setMuted(!volume.muted)}>
        {off ? <MdVolumeOff /> : <MdVolumeUp />}
      </Button>
      <Slider
        className="minami-volume-slider" size="small" aria-label={t.volumeLevel} min={0} max={1} step={0.05}
        value={off ? 0 : volume.volume}
        onChange={(_, value) => {
          volume.setMuted(value === 0);
          volume.setVolume(value as number);
        }}
        // The slider keeps its arrow keys; the player would otherwise seek with them.
        onKeyDown={(e) => e.stopPropagation()}
      />
    </div>
  );
}

const PlayPause = ({ className }: { className?: string }) => (
  <PlayButton
    render={(props, state) => (
      <Button {...(props as IconButtonProps)} className={className}>
        {state.ended ? <MdReplay /> : state.paused ? <MdPlayArrow /> : <MdPause />}
      </Button>
    )}
  />
);

const Fullscreen = () => (
  <FullscreenButton
    render={(props, state) => (
      <Button {...(props as IconButtonProps)}>{state.fullscreen ? <MdFullscreenExit /> : <MdFullscreen />}</Button>
    )}
  />
);

const Clock = () => (
  <Time.Group className="minami-time">
    <Time.Value type="current" />
    <Time.Separator> / </Time.Separator>
    <Time.Value type="duration" />
  </Time.Group>
);

/** The big play button; also what the intro shows while it waits. */
export const StartButton = () => <PlayPause className="minami-start" />;

export function PlayerControls({
  episode, settings, previewUrl, cors, onWatchParty, onScreenshot, documentPip,
}: {
  previewUrl?: string;
  /** Whether the media is loaded with CORS; the preview has to ask the same way. */
  cors: boolean;
  episode?: EpisodeInfo;
  settings: ReactNode;
  onWatchParty?: () => void;
  onScreenshot: () => void;
  documentPip: { active: boolean; toggle: () => void };
}) {
  const t = useStrings();
  const fullscreen = usePlayer(selectFullscreen)?.isFullscreen ?? false;
  const started = usePlayer(selectPlayback)?.started ?? false;
  const duration = usePlayer(selectTime)?.duration ?? 0;
  // Picture-in-picture is for desktops; the window that carries the subtitles is used where the browser has it.
  const pip = !window.matchMedia('(hover: hover)').matches ? null : supportsDocumentPip() ? (
    <Button aria-label={documentPip.active ? t.exitPip : t.enterPip} onClick={documentPip.toggle}><MdPictureInPictureAlt /></Button>
  ) : <PiPButton render={(props) => <Button {...(props as IconButtonProps)}><MdPictureInPictureAlt /></Button>} />;
  const [marker, setMarker] = useState<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const skin = marker?.closest('.media-skin');
    if (!skin) return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 600));
    observer.observe(skin);
    return () => observer.disconnect();
  }, [marker]);

  // A phone that is not in fullscreen has no room for the watch party panel.
  const party = fullscreen || !narrow ? onWatchParty : undefined;
  // Fullscreen and phones get the app layout; the embedded desktop player keeps the web one.
  const app = fullscreen || narrow;

  return (
    <div ref={setMarker} className={`minami-controls ${app ? 'minami-app' : 'minami-web'}${fullscreen ? ' minami-fullscreen' : ''}${narrow ? ' minami-narrow' : ''}${party ? '' : ' minami-noparty'}`}>
    <Controls.Root>
      <Controls.Backdrop className="minami-backdrop" />

      <Controls.Content className="minami-controls-content">
        {fullscreen && episode ? (
          <div className="minami-top">
            <div>
              <p className="minami-title">{episode.title}</p>
              {episode.subtitle && <p className="minami-subtitle">{episode.subtitle}</p>}
            </div>
            {episode.fansub && (
              <div className="minami-fansub">
                <div>
                  <p className="minami-fansub-name">{episode.fansub.name}</p>
                  {episode.fansub.translators && <p className="minami-subtitle minami-credits">{episode.fansub.translators}</p>}
                </div>
                {episode.fansub.avatar && <img className="minami-avatar" src={episode.fansub.avatar} alt="" />}
              </div>
            )}
          </div>
        ) : <span />}

        <div className="minami-center">{!started && duration > 0 && <StartButton />}</div>

        <div className="minami-bottom">
          <SeekBar previewUrl={previewUrl} cors={cors} />
          <div className="minami-row-controls">
            <div className="minami-group">
              <PlayPause />
              {!app && <Volume />}
              <Clock />
              {/* A narrow player has no room for it, and phones have volume keys. */}
              {app && !narrow && <Volume />}
            </div>
            <div className="minami-group">
              {party && <Button aria-label={t.watchParty} onClick={party}><MdGroups /></Button>}
              {(!app || fullscreen) && <Button aria-label={t.screenshot} onClick={onScreenshot}><MdCameraAlt /></Button>}
              {settings}
              {!fullscreen && pip}
              {/* The small window cannot go fullscreen. */}
              {!documentPip.active && <Fullscreen />}
            </div>
          </div>
        </div>
      </Controls.Content>
    </Controls.Root>
    </div>
  );
}
