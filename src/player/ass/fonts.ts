// Fonts for ASS subtitles. Only the fallback font that ships with JASSUB is included; add your own below.
import { parseAssUsedFonts } from '../fonts/assParser';
import { computeKeepFonts } from '../fonts/cjkStyles';
import { normalizeFamily } from '../fonts/normalize';

export interface AssFontOption {
  label: string;
  path: string;
  family: string;
  /** Extra names a subtitle file may use for this font. */
  aliases?: string[];
  /** Whether it has kana and kanji glyphs. */
  coversCjk?: boolean;
}

export const DEFAULT_ASS_FONT: AssFontOption = {
  label: 'Liberation Sans',
  family: 'Liberation Sans',
  path: '/jassub/default.woff2',
  aliases: ['Arial', 'Helvetica'],
};

/**
 * Used for Japanese text when the subtitle's font cannot draw it. Left empty because no CJK font is bundled, e.g.
 * `{ label: 'Noto Sans JP', family: 'Noto Sans JP', path: '/fonts/NotoSansJP-Regular.ttf', coversCjk: true }`.
 */
export const CJK_ASS_FONT: AssFontOption | null = null;

/** More fonts, listed in the settings menu and matched by name against the ones a subtitle uses. */
export const EXTRA_ASS_FONTS: AssFontOption[] = [];

export const ASS_FONTS: AssFontOption[] = [DEFAULT_ASS_FONT, ...(CJK_ASS_FONT ? [CJK_ASS_FONT] : []), ...EXTRA_ASS_FONTS];

const aliasEntries = (name: string, path: string) => ({ [name]: path, [name.toLowerCase()]: path });

/** Every name a font is known by, mapped to its file. */
export const ASS_FONT_ALIASES: Record<string, string> = Object.assign(
  {},
  ...ASS_FONTS.flatMap((font) => [font.family, font.label, ...(font.aliases ?? [])].map((name) => aliasEntries(name, font.path))),
);

/** The configured files the subtitle's fonts resolve to, plus which of them must be kept when fixing CJK styles. */
export function resolveAssFonts(rawText: string) {
  const urls: string[] = [];
  const resolved = parseAssUsedFonts(rawText).flatMap((requested) => {
    const wanted = normalizeFamily(requested.replace(/^@/, ''));
    const font = ASS_FONTS.find((f) => [f.family, ...(f.aliases ?? [])].some((name) => normalizeFamily(name) === wanted));
    if (!font) return [];
    if (!urls.includes(font.path)) urls.push(font.path);
    return [{ requestedFamily: requested, status: 'found', coversCjk: font.coversCjk }];
  });
  return { urls, keep: computeKeepFonts(resolved, rawText) };
}

const buffers = new Map<string, Uint8Array>();

export async function fetchFontBuffer(url: string): Promise<Uint8Array | null> {
  const cached = buffers.get(url);
  if (cached) return cached;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const data = new Uint8Array(await response.arrayBuffer());
    buffers.set(url, data);
    return data;
  } catch {
    return null;
  }
}
