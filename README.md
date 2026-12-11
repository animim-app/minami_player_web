# Minami Player (web)

A React video player built on [Video.js 10](https://videojs.org), with ASS subtitles rendered by [JASSUB](https://github.com/ThaUnknown/jassub).

The interface is available in English and Turkish.

## Features

- Desktop, phone and fullscreen layouts
- ASS/SSA subtitles with the file's own styles, or your own font, size, colours, spacing, outline and shadow
- Seek bar with opening/ending chapters and a frame preview
- Skip buttons for opening and ending, with optional auto-skip
- An optional intro video that plays before the main one
- Quality, playback speed, aspect ratio and flip
- Eight-band audio equalizer with presets
- Ambient Light: colours the page from the current frame
- Screenshot, right-click menu with video info
- Picture-in-picture on desktop, with subtitles and controls
- Scrolling timed comments, theme song cards, watch party panel (UI only)

## Getting started

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

`npm run build` type-checks and builds the demo, and `npm run preview` serves the build. The demo plays a sample video from Mux with [`public/demo/sample.ass`](public/demo/sample.ass) and has an EN/TR switch.

## Using it in your project

This is source code to copy, not an npm package.

1. Copy `src/player`, `src/videojs` and `src/lib` into your project, keeping them next to each other.
2. Copy `public/jassub` so that its files are served from `/jassub/`.
3. Install the `dependencies` listed in [`package.json`](package.json). The player is tested with React 18.

## Usage

```tsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import MinamiPlayer from './player/MinamiPlayer';

const theme = createTheme({ palette: { mode: 'dark' } });

export function Watch() {
  return (
    <ThemeProvider theme={theme}>
      <MinamiPlayer
        src="https://example.com/video.mp4" // MP4 or HLS (.m3u8)
        assUrl="/subtitles/episode.ass"
        locale="en"
        opening={[60, 150]} // seconds
        ending={[1300, 1390]}
        episode={{ title: 'Series title', subtitle: 'Episode 1' }}
      />
    </ThemeProvider>
  );
}
```

The player uses Material UI components, so give it a dark MUI theme.

### Props

Only `src` is required.

| Prop | Type | Purpose |
| --- | --- | --- |
| `src` | `string` | Video address |
| `qualities` | `{ label, url }[]` | MP4 renditions of `src`. HLS levels are listed automatically |
| `locale` | `'en' \| 'tr'` | Interface language, `'en'` by default |
| `assUrl` | `string` | ASS subtitle file. Without it the subtitle settings are hidden |
| `introUrl` | `string` | Video played before `src` |
| `opening`, `ending` | `[start, end]` | Segments in seconds: chapters on the seek bar and skip buttons |
| `episode` | `{ title, subtitle?, fansub?: { name, translators?, avatar? } }` | Header and credits shown in fullscreen |
| `themes` | `{ opening?, ending? }` of `{ title, artist?, coverUrl?, spotifyUrl?, youtubeMusicUrl? }` | Song cards shown during the segments |
| `comments` | `{ id, author, text, time }[]` | Comments that scroll across at `time` seconds |
| `watchParty` | `{ roomId?, participants?, onCreate, onJoin, onLeave }` | Adds the watch party button and panel. Rooms and syncing are up to you. Hidden on narrow players outside fullscreen |
| `autoPlay` | `boolean` | Start playing where the browser allows it |
| `prefs`, `onPrefsChange` | `{ ambientLight, autoSkip, autoFullscreen, danmaku, ratio, flip }` | Player choices for you to persist |
| `subtitlePrefs`, `onSubtitlePrefsChange` | `SubtitlePrefs` | Subtitle settings for you to persist |
| `message` | `string` | A notice shown for a few seconds |
| `canAutoSkip` | `boolean` | Set to `false` when something else controls the position |
| `onVideo` | `(video \| null) => void` | The `<video>` element, `null` while the intro plays |
| `onIntroDone` | `() => void` | The intro ended or was skipped |
| `onOpeningSkip` | `(time) => void` | The opening is about to be skipped |

Volume and equalizer settings are saved in `localStorage` by the player itself.

### Cross-origin media

Screenshots, the equalizer and Ambient Light need the video server to send CORS headers. Without them the video still plays.

### Keyboard

`Space` play/pause (hold for 2x) · `K` play/pause · `←` `→` seek 10 s · `↑` `↓` volume · `M` mute · `F` fullscreen · `I` picture-in-picture · `C` subtitles · `0`–`9` jump to a percentage

### Mouse and touch

- **Mouse:** click to play or pause, double-click the middle for fullscreen, right-click for the player menu and video info
- **Touch:** tap to show or hide the controls
- **Both:** double-click or double-tap a side to seek 10 s, press and hold for 2x speed

## Picture-in-picture

On desktop Chrome and Edge the player uses the [Document Picture-in-Picture API](https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API): the whole player moves into the small window, so ASS subtitles, controls and shortcuts come with it. The API needs HTTPS or `localhost`. Other desktop browsers fall back to the video's own picture-in-picture, which shows no subtitles. There is no picture-in-picture button on touch devices. See [`src/player/useDocumentPip.ts`](src/player/useDocumentPip.ts).

## Languages

The strings live in [`src/player/i18n.ts`](src/player/i18n.ts). To add a language, add it there and register its Video.js locale next to the Turkish one in [`src/player/MinamiPlayer.tsx`](src/player/MinamiPlayer.tsx).

## Fonts

Only the fallback font that ships with JASSUB (Liberation Sans) is included. Add your own, including a CJK font for Japanese text, in [`src/player/ass/fonts.ts`](src/player/ass/fonts.ts). Check each font's license before you distribute it.

## Layout

| Path | Contents |
| --- | --- |
| `src/player` | The player: controls, menus, overlays, subtitles, styles |
| `src/videojs` | Skin components and CSS from the Video.js registry |
| `src/demo` | Demo page |
| `public/jassub` | JASSUB worker and WebAssembly files |

## Built with

| Project | Used for | License |
| --- | --- | --- |
| [Video.js 10](https://github.com/videojs/v10) (`@videojs/react`, `@videojs/core`) | Player core, skin and UI primitives | Apache-2.0 |
| [`@videojs/hlsjs-video`](https://github.com/videojs/v10) and [hls.js](https://github.com/video-dev/hls.js) | HLS playback | Apache-2.0 |
| [JASSUB](https://github.com/ThaUnknown/jassub) ([libass](https://github.com/libass/libass) compiled to WebAssembly) | ASS subtitle rendering | LGPL-2.1-or-later and the licenses of its bundled libraries |
| [artplayer-plugin-jassub](https://github.com/zhw2590582/ArtPlayer) | Loads and drives JASSUB | MIT |
| [Material UI](https://github.com/mui/material-ui) and [Emotion](https://github.com/emotion-js/emotion) | Buttons, sliders, dialogs | MIT |
| [react-icons](https://github.com/react-icons/react-icons) | Icons (Material Design, Simple Icons) | MIT |
| [cn](https://www.npmjs.com/package/cn) | Class name merging | MIT |
| [React](https://react.dev) and [Vite](https://vite.dev) | UI and tooling | MIT |
| [Liberation Fonts](https://github.com/liberationfonts/liberation-fonts) | Default subtitle font | SIL OFL 1.1 |

The files in `src/videojs` come from Video.js and keep its Apache-2.0 license. The files in `public/jassub` are builds of JASSUB and its libraries and keep their own licenses; in `jassub-worker.js` console output is silenced.
