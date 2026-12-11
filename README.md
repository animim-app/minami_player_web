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
- Screenshot, picture-in-picture, right-click menu with video info
- Scrolling timed comments, theme song cards, watch party panel (UI only)

## Getting started

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

`npm run build` type-checks and builds the demo.

## Usage

```tsx
import MinamiPlayer from './player/MinamiPlayer';

<MinamiPlayer
  src="https://example.com/video.mp4"   // MP4 or HLS (.m3u8)
  assUrl="/subtitles/episode.ass"
  opening={[60, 150]}                   // seconds
  ending={[1300, 1390]}
/>
```

The player uses Material UI components, so wrap it in a dark MUI theme (see [`src/demo/main.tsx`](src/demo/main.tsx)).

| Prop | Purpose |
| --- | --- |
| `src`, `qualities` | Video address and optional MP4 renditions |
| `locale` | `'en'` (default) or `'tr'` |
| `assUrl` | ASS subtitle file |
| `introUrl`, `onIntroDone` | Intro video played first |
| `opening`, `ending`, `onOpeningSkip` | Skippable segments |
| `episode` | Title and credits shown in fullscreen |
| `themes` | Theme song cards |
| `comments` | Timed comments |
| `watchParty` | Participants and create/join/leave callbacks; syncing is up to you |
| `prefs`, `onPrefsChange` | Player choices for you to persist |
| `subtitlePrefs`, `onSubtitlePrefsChange` | Subtitle settings for you to persist |
| `autoPlay`, `message`, `canAutoSkip`, `onVideo` | Playback control and access to the `<video>` element |

Volume and equalizer settings are saved in `localStorage` by the player itself.

### Cross-origin media

Screenshots, the equalizer and Ambient Light need the video server to send CORS headers. Without them the video still plays.

### Keyboard

`Space` play/pause (hold for 2x) · `K` play/pause · `←` `→` seek 10 s · `↑` `↓` volume · `M` mute · `F` fullscreen · `I` picture-in-picture · `C` subtitles · `0`–`9` jump to a percentage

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
