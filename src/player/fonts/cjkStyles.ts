import { analyzeAssFonts } from './assAnalysis';
import { normalizeFamily } from './normalize';

/** "Arial_0.ttf" -> "arial" ; used only to match [Fonts] file names against family names. */
function embeddedStem(fileName: string): string {
  return normalizeFamily(fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_\- ]\d+$/, ''));
}

function matchesEmbedded(family: string, embedded: string[]): boolean {
  const wanted = normalizeFamily(family);
  if (!wanted) return false;
  return embedded.some((file) => {
    const stem = embeddedStem(file);
    return !!stem && (stem === wanted || stem.includes(wanted) || wanted.includes(stem));
  });
}

/**
 * CJK fallback for ASS subtitles, without overriding what the subtitle author chose.
 *
 * Latin fonts have no Japanese glyphs, so lines with kana/kanji set in such a font would render as
 * boxes. The old behaviour rewrote EVERY font on a line containing CJK text, destroying deliberate
 * choices (karaoke fonts, signs). Now a font is replaced only when it cannot show the text:
 *   - the font is configured AND marked as covering CJK    -> kept
 *   - the script embeds the font itself                    -> kept
 *   - anything else (not configured, or no CJK glyphs)       -> replaced by the CJK fallback
 * Pure and dependency-free.
 */

const CJK_REGEX = /[぀-ヿ㐀-䶿一-鿿豈-﫿ｦ-ﾟ]/;

export const isCjkText = (text: string): boolean => CJK_REGEX.test(text);

export interface ResolvedFontLike {
  requestedFamily: string;
  status?: 'found' | 'missing' | 'fallback' | string;
  /** Whether the matched font has CJK/kana glyphs. */
  coversCjk?: boolean;
}

/** Normalised family names that must not be overridden. */
export function computeKeepFonts(resolved: ResolvedFontLike[] | undefined, assText: string): Set<string> {
  const keep = new Set<string>();
  for (const item of resolved || []) {
    if (item.status === 'found' && item.coversCjk) keep.add(normalizeFamily(item.requestedFamily.replace(/^@/, '')));
  }
  if (assText) {
    const analysis = analyzeAssFonts(assText);
    if (analysis.embeddedFonts.length > 0) {
      for (const usage of analysis.usages) {
        if (matchesEmbedded(usage.family, analysis.embeddedFonts)) keep.add(normalizeFamily(usage.family));
      }
    }
  }
  return keep;
}

const isKept = (family: string, keep: ReadonlySet<string> | undefined): boolean =>
  !!keep && keep.has(normalizeFamily(family.replace(/^@/, '')));

export function fixAssCjkStyles(assContent: string, cjkFontFamily: string, keep?: ReadonlySet<string>): string {
  if (!assContent || !isCjkText(assContent)) return assContent;

  try {
    const lines = assContent.split(/\r?\n/);
    const styleCjkUsage = new Set<string>();

    for (const line of lines) {
      if (line.startsWith('Dialogue:')) {
        const parts = line.split(',');
        const styleName = parts[3]?.trim();
        const text = parts.slice(9).join(',');
        if (styleName && isCjkText(text)) styleCjkUsage.add(styleName.toLowerCase());
      }
    }

    let inStyles = false;
    const out: string[] = [];

    for (let line of lines) {
      if (line.startsWith('[')) {
        inStyles = line === '[V4+ Styles]' || line === '[V4 Styles]';
        out.push(line);
        continue;
      }

      if (inStyles && line.startsWith('Style:')) {
        const parts = line.slice(6).split(',');
        const styleName = parts[0]?.trim();
        const isKanjiStyle = /kanji|japan|cjk|kana/i.test(styleName || '') || styleCjkUsage.has((styleName || '').toLowerCase());

        if (isKanjiStyle && parts[1] !== undefined && !isKept(parts[1].trim(), keep)) {
          parts[1] = cjkFontFamily;
          line = 'Style:' + parts.join(',');
        }
      }

      if (line.startsWith('Dialogue:') && isCjkText(line)) {
        line = line.replace(/\\fn([^\\}]+)/gi, (match, name: string) => (isKept(name.trim(), keep) ? match : `\\fn${cjkFontFamily}`));
      }

      out.push(line);
    }

    return out.join('\n');
  } catch {
    return assContent;
  }
}
