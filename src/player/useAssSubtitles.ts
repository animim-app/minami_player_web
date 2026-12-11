'use client';

import artplayerPluginJassub from 'artplayer-plugin-jassub';
import { useEffect, useRef, useState } from 'react';

import { fixAssCjkStyles } from './fonts/cjkStyles';
import {
  ASS_FONT_ALIASES, type AssFontOption, CJK_ASS_FONT, DEFAULT_ASS_FONT, fetchFontBuffer, resolveAssFonts,
} from './ass/fonts';
import { type AssStyleState, createAssRewriters, fallbackCjkRuns } from './ass/rewrite';

export interface SubtitlePrefs extends AssStyleState {
  visible: boolean;
  fontPath: string;
}

export const DEFAULT_PREFS: SubtitlePrefs = {
  visible: true,
  fontPath: DEFAULT_ASS_FONT.path,
  useEmbeddedAssStyle: true,
  fontScale: 1,
  letterSpacing: 0,
  lineHeight: 1.2,
  outlinePx: 5,
  backgroundBox: true,
  textColor: { r: 255, g: 255, b: 255 },
  outlineColor: { r: 0, g: 0, b: 0 },
};

const texts = new Map<string, Promise<string>>();

/**
 * The file's text, downloaded once per page and keyed without the query string: a signed address may expire while the
 * player is open, so the file is fetched as soon as it is known and not asked for again when the player is rebuilt.
 */
function loadText(url: string) {
  const key = url.startsWith('http') ? url.split('?')[0] : url;
  let text = texts.get(key);
  if (!text) {
    text = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`Altyazı indirilemedi (HTTP ${response.status})`);
      return response.text();
    });
    texts.set(key, text);
    text.catch(() => texts.delete(key));
  }
  return text;
}

/**
 * Draws an ASS file over `video` with JASSUB, through artplayer-plugin-jassub. The plugin only needs `video` and a
 * destroy hook from the player, so it runs without ArtPlayer. The worker files are served from `public/jassub`.
 */
export function useAssSubtitles(
  video: HTMLVideoElement | null,
  assUrl: string | undefined,
  prefs: SubtitlePrefs,
  fonts: AssFontOption[],
) {
  const [engine, setEngine] = useState<{ jassub: any; text: string; keep: any; urls: string[] } | null>(null);
  const [error, setError] = useState('');
  const added = useRef(new Set<string>());

  // Ahead of the video, which may be an intro away.
  useEffect(() => {
    if (assUrl) loadText(assUrl).catch(() => {});
  }, [assUrl]);

  useEffect(() => {
    if (!video || !assUrl) return;
    let cancelled = false;
    let jassub: any;
    added.current = new Set();
    setError('');

    (async () => {
      const text = await loadText(assUrl);
      const { urls, keep } = resolveAssFonts(text);
      if (cancelled) return;

      const plugin = artplayerPluginJassub({
        subUrl: assUrl,
        // Without it the engine downloads the file a second time.
        subContent: text,
        workerUrl: '/jassub/jassub-worker.js',
        wasmUrl: '/jassub/jassub-worker.wasm',
        modernWasmUrl: '/jassub/jassub-worker-modern.wasm',
        legacyWasmUrl: '/jassub/jassub-worker.wasm.js',
        fonts: [DEFAULT_ASS_FONT.path],
        availableFonts: ASS_FONT_ALIASES,
        fallbackFont: DEFAULT_ASS_FONT.family,
        useLocalFonts: false,
        debug: false,
      } as any);
      jassub = (plugin({ video, on: () => {} } as any) as any).instance;
      setEngine({ jassub, text, keep, urls });
    })().catch((e) => !cancelled && setError(e?.message ?? String(e)));

    return () => {
      cancelled = true;
      setEngine(null);
      jassub?.destroy();
    };
  }, [video, assUrl]);

  useEffect(() => {
    if (!engine) return;
    const { jassub, text, keep, urls } = engine;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;

    (async () => {
      const font = fonts.find((f) => f.path === prefs.fontPath);
      const family = font?.family || DEFAULT_ASS_FONT.family;
      const cjk = CJK_ASS_FONT?.family;
      const { forceAssFontFamily, sanitizeAssForCustomStyle } = createAssRewriters({ current: prefs }, family);
      const styled = prefs.useEmbeddedAssStyle ? text : sanitizeAssForCustomStyle(forceAssFontFamily(text, family));
      // Without a CJK font there is nothing to fall back to, and the text is left as written.
      const track = !cjk ? styled
        : prefs.useEmbeddedAssStyle ? fixAssCjkStyles(styled, cjk, keep)
        : family === cjk ? styled : fallbackCjkRuns(styled, cjk);

      // Font files are handed over as bytes before the track, so the worker has them when it lays the text out.
      const queue = [DEFAULT_ASS_FONT.path, CJK_ASS_FONT?.path, prefs.fontPath, ...urls].filter(
        (path, i, all) => path && all.indexOf(path) === i && !added.current.has(path),
      );
      const data = await Promise.all(queue.map((path) => fetchFontBuffer(path!)));
      if (cancelled) return;
      data.forEach((buffer, i) => {
        if (!buffer?.length) return;
        added.current.add(queue[i]!);
        jassub.addFont(buffer);
      });
      // libass draws any font name it cannot match in the default one, so the file's own style gets the original default back
      // instead of keeping the font last picked in the menu.
      jassub.setDefaultFont?.(prefs.useEmbeddedAssStyle ? DEFAULT_ASS_FONT.family : family);
      if (prefs.visible) jassub.setTrack(track);
      else jassub.freeTrack();
      // The worker parses the track later, and a paused video is only repainted by a resize .
      for (const delay of [120, 350, 800, 1500]) timers.push(setTimeout(() => jassub.resize(), delay));
    })();

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [engine, prefs, fonts]);

  return error;
}
