'use client';

import { type Locale, STRINGS, StringsContext, useStrings } from './i18n';
import { selectFullscreen, selectPlayback, useCreateTextTrack, usePlayer } from '@videojs/react';
import { I18nProvider } from '@videojs/react/i18n';
import '@videojs/react/i18n/locales/tr/register';
import { HlsJsVideo } from '@videojs/react/media/hlsjs-video';
import { Video, VideoPlayer } from '@videojs/react/video';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MdSkipNext } from 'react-icons/md';

import { ASS_FONTS } from './ass/fonts';

import { Container } from '../videojs/ui/container';
import { ErrorDialog } from '../videojs/ui/error-dialog';
import { StatusAnnouncer } from '../videojs/ui/status-announcer';
import { VolumeIndicator } from '../videojs/ui/volume-indicator';
import '../videojs/styles/indicators.css';
import { ContextMenu } from './ContextMenu';
import { PlayerInput } from './Input';
import { AmbientLight } from './AmbientLight';
import { Loading, PlayFlash, stopTaps, ThemeCard, useFaded, type ThemeSong } from './Overlays';
import { type EpisodeInfo, PlayerControls, StartButton } from './PlayerControls';
import { type PlayerPrefs, SettingsMenu } from './SettingsMenu';
import { DEFAULT_PREFS, type SubtitlePrefs, useAssSubtitles } from './useAssSubtitles';
import { useDocumentPip } from './useDocumentPip';
import { useEqualizer } from './useEqualizer';
import { type WatchParty, WatchPanel } from './WatchPanel';
import './minami.css';

const STORAGE_KEY = 'minami_player_settings';

function storage(): { volume?: number } {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') ?? {};
  } catch {
    return {};
  }
}

export interface DanmakuComment {
  id: string;
  author: string;
  text: string;
  /** Seconds. */
  time: number;
}

export interface MinamiPlayerProps {
  src: string;
  /** Language of the interface; English by default. */
  locale?: Locale;
  assUrl?: string;
  introUrl?: string;
  /** Seconds. */
  opening?: [number, number];
  ending?: [number, number];
  episode?: EpisodeInfo;
  comments?: DanmakuComment[];
  watchParty?: WatchParty;
  /** MP4 renditions of `src`; the first one plays. */
  qualities?: { label: string; url: string }[];
  themes?: { opening?: ThemeSong; ending?: ThemeSong };
  /** Starts by itself where the browser allows it. */
  autoPlay?: boolean;
  /** Viewer's choices the page remembers between episodes. */
  prefs?: Partial<PlayerPrefs>;
  onPrefsChange?: (patch: Partial<PlayerPrefs>) => void;
  /** Subtitle settings saved earlier; they may arrive after the player is up. */
  subtitlePrefs?: Partial<SubtitlePrefs>;
  onSubtitlePrefsChange?: (patch: Partial<SubtitlePrefs>) => void;
  /** A line shown for a few seconds, e.g. where playback continued from. */
  message?: string;
  /** False when something else decides the position, as for a watch party guest. */
  canAutoSkip?: boolean;
  /** The episode's video element, null while the intro plays. */
  onVideo?: (video: HTMLVideoElement | null) => void;
  /** The intro ended or was skipped. Dropping `introUrl` also ends it, without this call. */
  onIntroDone?: () => void;
  /** The opening is about to be skipped from the given second. */
  onOpeningSkip?: (time: number) => void;
}

/** Splits the seek bar at the opening and ending; "♪" marks the theme-song parts. */
function Chapters({ opening, ending }: Pick<MinamiPlayerProps, 'opening' | 'ending'>) {
  const t = useStrings();
  const cues = useMemo(
    () =>
      [
        { range: opening, text: `♪ ${t.openingChapter}` },
        { range: ending, text: `♪ ${t.endingChapter}` },
      ]
        .filter(({ range }) => range && range[1] > range[0])
        .map(({ range, text }) => ({ startTime: range![0], endTime: range![1], text })),
    [opening, ending, t],
  );
  useCreateTextTrack({ kind: 'chapters', cues });
  return null;
}

/** Enters fullscreen on the first play, while the click that started it still counts as the user's gesture. */
function AutoFullscreen({ enabled, video }: { enabled: boolean; video: HTMLVideoElement | null }) {
  const fullscreen = usePlayer(selectFullscreen);
  const done = useRef(false);
  const request = useRef(fullscreen?.requestFullscreen);
  request.current = fullscreen?.requestFullscreen;

  useEffect(() => {
    if (!video || !enabled) return;
    const onPlay = () => {
      if (done.current) return;
      done.current = true;
      if (!document.fullscreenElement) request.current?.().catch(() => {});
    };
    video.addEventListener('play', onPlay);
    return () => video.removeEventListener('play', onPlay);
  }, [video, enabled]);

  return null;
}

/** While the intro waits for its first play there is only the start button; once it runs, nothing. */
function IntroStart() {
  const started = usePlayer(selectPlayback)?.started;
  return started ? null : <div className="minami-intro-start" ref={stopTaps}><StartButton /></div>;
}

export default function MinamiPlayer(props: MinamiPlayerProps) {
  const { src, assUrl, introUrl, opening, ending, comments, locale = 'en' } = props;
  const t = STRINGS[locale];
  const [intro, setIntro] = useState(Boolean(introUrl));
  const hadIntro = useRef(Boolean(introUrl));
  const introDone = useRef(props.onIntroDone);
  introDone.current = props.onIntroDone;
  const endIntro = () => {
    setIntro(false);
    introDone.current?.();
  };
  useEffect(() => {
    if (!introUrl) setIntro(false);
  }, [introUrl]);
  // The player is drawn into an element of its own, so that it can move to the picture-in-picture window and back.
  const [host] = useState(() => document.createElement('div'));
  const home = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    home.current?.appendChild(host);
    return () => host.remove();
  }, [host]);
  const pip = useDocumentPip(host, home);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [time, setTime] = useState(0);
  const [subtitle, setSubtitle] = useState<SubtitlePrefs>(DEFAULT_PREFS);
  const [player, setPlayer] = useState<PlayerPrefs>({
    ambientLight: true, autoSkip: false, autoFullscreen: false, danmaku: true, ratio: 'default', flip: 'normal', ...props.prefs,
  });
  const changePlayer = (patch: Partial<PlayerPrefs>) => {
    setPlayer((s) => ({ ...s, ...patch }));
    props.onPrefsChange?.(patch);
  };
  useEffect(() => {
    if (props.subtitlePrefs) setSubtitle((s) => ({ ...s, ...props.subtitlePrefs }));
  }, [props.subtitlePrefs]);
  const changeSubtitle = (patch: Partial<SubtitlePrefs>) => {
    setSubtitle((s) => ({ ...s, ...patch }));
    props.onSubtitlePrefsChange?.(patch);
  };
  const [notice, setNotice] = useState('');
  const eq = useEqualizer(video);

  const [quality, setQuality] = useState(props.qualities?.some((q) => q.url === src) ? src : (props.qualities?.[0]?.url ?? src));
  const [partyOpen, setPartyOpen] = useState(false);
  const [closedTheme, setClosedTheme] = useState<ThemeSong | null>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  // The intro and the episode share one media element, like two entries of a playlist.
  const url = intro ? introUrl! : quality;
  // The HLS element also plays plain files, so it covers an MP4 intro before an HLS episode.
  const hls = /\.m3u8($|\?)/i.test(quality);
  // Started from the intro, the episode continues by itself.
  const continuing = !intro && hadIntro.current;
  const autoPlay = useRef(Boolean(props.autoPlay));

  // The media element is replaced when the intro hands over to the episode, so follow it.
  useEffect(() => {
    if (!root) return;
    const find = () => setVideo(root.querySelector('video'));
    find();
    const observer = new MutationObserver(find);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    if (!video) return;
    const onTime = () => setTime(video.currentTime);
    const onEnded = () => endIntro();
    const onReady = () => {
      const saved = resume.current;
      resume.current = null;
      if (saved) video.currentTime = saved.time;
      // Autoplay is for the first load; a quality change keeps what the viewer was doing.
      if (saved ? saved.playing : continuing || autoPlay.current) void video.play().catch(() => {});
    };
    video.addEventListener('timeupdate', onTime);
    if (intro) video.addEventListener('ended', onEnded);
    video.addEventListener('loadedmetadata', onReady);
    return () => {
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('loadedmetadata', onReady);
    };
  }, [video, intro, continuing]);

  const onVideo = useRef(props.onVideo);
  onVideo.current = props.onVideo;
  useEffect(() => {
    onVideo.current?.(intro ? null : video);
  }, [video, intro]);

  useEffect(() => {
    if (props.message) setNotice(props.message);
  }, [props.message]);

  useEffect(() => {
    if (!video) return;
    const saved = storage().volume;
    if (typeof saved === 'number' && saved >= 0 && saved <= 1) video.volume = saved;
    const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...storage(), volume: video.volume }));
    video.addEventListener('volumechange', save);
    return () => video.removeEventListener('volumechange', save);
  }, [video]);

  const subtitleError = useAssSubtitles(intro ? null : video, assUrl, subtitle, ASS_FONTS);
  const [shownError, setShownError] = useState('');
  useEffect(() => {
    setShownError(subtitleError);
    if (!subtitleError) return;
    const timer = setTimeout(() => setShownError(''), 6000);
    return () => clearTimeout(timer);
  }, [subtitleError]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const screenshot = () => {
    if (!video?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    try {
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `minami-${Math.floor(video.currentTime)}.png`;
      link.click();
    } catch {
      setNotice(t.screenshotBlocked);
    }
  };

  const segment = !intro && [
    { range: opening, label: t.skipOpening, song: props.themes?.opening },
    { range: ending, label: t.skipEnding, song: props.themes?.ending },
  ].find(({ range }) => range && range[1] > range[0] && time >= range[0] && time < range[1] - 1);

  const skipFaded = useFaded(segment ? segment.label : '');

  const skip = () => {
    if (!video || !segment) return;
    if (segment.range === opening) props.onOpeningSkip?.(video.currentTime);
    video.currentTime = segment.range![1];
  };

  // "Oto. jenerik atla" is about the opening only.
  const autoSkips = Boolean(segment && segment.range === opening && player.autoSkip && props.canAutoSkip !== false);

  useEffect(() => {
    if (autoSkips) skip();
  });

  // A comment stays on screen from its time until its crossing ends.
  const visibleComments = player.danmaku && !intro ? comments?.filter((c) => time >= c.time && time < c.time + 8) : undefined;
  // CORS lets the equalizer, screenshots and subtitles read the media. A server that refuses it fails to load, and the
  // source is then loaded again without it.
  const [noCors, setNoCors] = useState('');
  const cors = noCors !== url;
  const mediaProps = {
    src: url,
    playsInline: true,
    crossOrigin: cors ? ('anonymous' as const) : undefined,
    onError: (e: { currentTarget: HTMLMediaElement }) => {
      if (cors && e.currentTarget.readyState === 0) setNoCors(url);
    },
  };
  const song = segment ? segment.song : undefined;

  const changeQuality = (next: string) => {
    if (video) resume.current = { time: video.currentTime, playing: !video.paused };
    setQuality(next);
  };

  const tree = (
    <div className="minami-videojs" ref={setRoot}>
      {/* The page's glow has nothing to surround while the player is in its own window. */}
      {player.ambientLight && !intro && !pip.view && <AmbientLight video={video} />}
      <VideoPlayer>
        <StringsContext.Provider value={t}>
        <I18nProvider locale={locale}>
          <Container className="video-skin minami-skin" data-theme="neutral" data-preset="video" data-ratio={player.ratio} data-flip={player.flip}>
            {hls ? <HlsJsVideo key={String(cors)} {...mediaProps} /> : <Video key={String(cors)} {...mediaProps} />}
            {!intro && <Chapters opening={opening} ending={ending} />}
            <AutoFullscreen enabled={player.autoFullscreen && !pip.view} video={video} />
            <Loading />
            <PlayFlash video={video} />
            <ErrorDialog />
            {intro ? (
              <>
                <IntroStart />
                <button type="button" className="minami-intro-skip" ref={stopTaps} onClick={endIntro}>
                  {t.skipIntro} <MdSkipNext />
                </button>
              </>
            ) : (
              <PlayerControls
                cors={cors}
                episode={props.episode}
                // The preview only needs small frames, so it takes the last, lightest rendition.
                previewUrl={hls ? undefined : (props.qualities?.at(-1)?.url ?? src)}
                onWatchParty={props.watchParty && (() => setPartyOpen((open) => !open))}
                onScreenshot={screenshot}
                documentPip={{ active: Boolean(pip.view), toggle: pip.toggle }}
                settings={
                  <SettingsMenu
                    hasSubtitles={Boolean(assUrl)}
                    subtitle={subtitle}
                    onSubtitle={changeSubtitle}
                    player={player}
                    onPlayer={changePlayer}
                    fonts={ASS_FONTS}
                    eq={eq}
                    qualities={props.qualities}
                    quality={quality}
                    onQuality={changeQuality}
                  />
                }
              />
            )}
            <PlayerInput
              view={pip.view ?? window}
              onPip={pip.toggle}
              intro={intro}
              root={root}
              video={video}
              onToggleSubtitles={
                assUrl && !intro
                  ? () => {
                      changeSubtitle({ visible: !subtitle.visible });
                      setNotice(subtitle.visible ? t.subtitlesOff : t.subtitlesOn);
                    }
                  : undefined
              }
            />
            <ContextMenu
              view={pip.view ?? window}
              root={root}
              video={video}
              ratio={player.ratio}
              flip={player.flip}
              onPlayer={changePlayer}
              quality={props.qualities?.find((q) => q.url === quality)?.label}
            />
            <StatusAnnouncer />
            <VolumeIndicator />

            {visibleComments?.map((c, i) => (
              <p key={c.id} className="minami-danmaku" style={{ top: 16 + (i % 3) * 42 }}>
                <b>{c.author}:</b> {c.text}
              </p>
            ))}
            {segment && !autoSkips && (
              <button type="button" className={`minami-skip${skipFaded ? ' minami-faded' : ''}`} ref={stopTaps} onClick={skip}>{segment.label}</button>
            )}
            {song && song !== closedTheme && <ThemeCard song={song} onClose={() => setClosedTheme(song)} />}
            {partyOpen && !intro && props.watchParty && <WatchPanel party={props.watchParty} onClose={() => setPartyOpen(false)} />}
            {(shownError || notice) && <p className={shownError ? 'minami-error' : 'minami-error minami-notice'}>{shownError ? `${t.subtitleFailed} (${shownError})` : notice}</p>}
          </Container>
        </I18nProvider>
        </StringsContext.Provider>
      </VideoPlayer>
    </div>
  );

  return (
    <div className="minami-home" ref={home}>
      {pip.view && (
        <div className="minami-away">
          <p>{t.inPip}</p>
          <button type="button" onClick={pip.toggle}>{t.backToPage}</button>
        </div>
      )}
      {createPortal(tree, host)}
    </div>
  );
}
