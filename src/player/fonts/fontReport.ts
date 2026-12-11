import { analyzeAssFonts, type AssFontAnalysis } from './assAnalysis';
import { normalizeFamily as normalizeFontFamily } from './normalize';
import type { FontResolveRequestItem, FontResolveResultItem } from './types';

/**
 * Turns the fonts an ASS script wants into a plain report: which ones Minami has (and whether the exact
 * weight/style exists), which ones the script embeds itself, and which are missing.
 *
 * "Missing" does NOT mean broken for viewers: the players substitute a fallback font so the subtitle
 * still renders. The report exists for fansubs, who keep their fonts on the CDN precisely so the
 * intended look is preserved; a missing font tells them to upload it.
 */

export const FONT_REPORT_VERSION = 1;

export type FontStatus = 'found' | 'embedded' | 'missing';

export interface FontReportItem {
  family: string;
  bold: boolean;
  italic: boolean;
  status: FontStatus;
  /** Family exists but not in the wanted weight/style; the player will approximate (e.g. synthetic bold). */
  approximated: boolean;
  /** Registry family that satisfies the request (found only). */
  resolvedFamily?: string;
  usedInDialogue: boolean;
  count: number;
  styles: string[];
  reason: string;
}

export interface FontReport {
  version: number;
  analyzedAt: string;
  fonts: FontReportItem[];
  embeddedFonts: string[];
  summary: {
    total: number;
    found: number;
    embedded: number;
    missing: number;
    approximated: number;
    /** Fonts that are only declared by a style and never shown. */
    unused: number;
  };
  missingFamilies: string[];
}

export type FontResolver = (items: FontResolveRequestItem[]) => Promise<{ results: FontResolveResultItem[] }>;

/** "Arial_0.ttf" -> "arial" ; used only to match [Fonts] file names against family names. */
function embeddedStem(fileName: string): string {
  return normalizeFontFamily(fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_\- ]\d+$/, ''));
}

export function matchesEmbedded(family: string, embedded: string[]): boolean {
  const wanted = normalizeFontFamily(family);
  if (!wanted) return false;
  return embedded.some((file) => {
    const stem = embeddedStem(file);
    return !!stem && (stem === wanted || stem.includes(wanted) || wanted.includes(stem));
  });
}

export async function buildFontReport(
  input: string | AssFontAnalysis,
  resolve: FontResolver,
  now: Date = new Date()
): Promise<FontReport> {
  const analysis = typeof input === 'string' ? analyzeAssFonts(input) : input;

  const requests: FontResolveRequestItem[] = analysis.usages.map((u) => ({
    family: u.family,
    weight: u.bold ? 700 : 400,
    style: u.italic ? 'italic' : 'normal',
  }));
  const { results } = requests.length ? await resolve(requests) : { results: [] as FontResolveResultItem[] };

  const fonts: FontReportItem[] = analysis.usages.map((usage, i) => {
    const result = results[i];
    const base = {
      family: usage.family,
      bold: usage.bold,
      italic: usage.italic,
      usedInDialogue: usage.count > 0,
      count: usage.count,
      styles: usage.styles,
    };

    if (result?.resolved) {
      const exact = result.weight === (usage.bold ? 700 : 400) && result.style === (usage.italic ? 'italic' : 'normal');
      return {
        ...base,
        status: 'found' as const,
        approximated: !exact,
        resolvedFamily: result.family,
        reason: exact ? 'Yazı tipi CDN\'de mevcut' : 'Aile mevcut ama istenen ağırlık/stil yok; oynatıcı en yakınını kullanır',
      };
    }
    if (matchesEmbedded(usage.family, analysis.embeddedFonts)) {
      return { ...base, status: 'embedded' as const, approximated: false, reason: 'Yazı tipi altyazı dosyasına gömülü' };
    }
    return {
      ...base,
      status: 'missing' as const,
      approximated: false,
      reason: 'CDN\'de yok ve dosyada gömülü değil; oynatıcı yedek yazı tipini kullanır',
    };
  });

  const count = (pred: (f: FontReportItem) => boolean) => fonts.filter(pred).length;
  return {
    version: FONT_REPORT_VERSION,
    analyzedAt: now.toISOString(),
    fonts,
    embeddedFonts: analysis.embeddedFonts,
    summary: {
      total: fonts.length,
      found: count((f) => f.status === 'found'),
      embedded: count((f) => f.status === 'embedded'),
      missing: count((f) => f.status === 'missing'),
      approximated: count((f) => f.approximated),
      unused: count((f) => !f.usedInDialogue),
    },
    missingFamilies: Array.from(new Set(fonts.filter((f) => f.status === 'missing' && f.usedInDialogue).map((f) => f.family))),
  };
}

/** Compact form stored on the subtitle entry (the full report is recomputed on demand). */
export interface StoredFontAnalysis {
  version: number;
  analyzedAt: string;
  total: number;
  found: number;
  embedded: number;
  missing: number;
  approximated: number;
  missingFamilies: string[];
  embeddedFonts: string[];
}

export function summarizeForStorage(report: FontReport): StoredFontAnalysis {
  return {
    version: report.version,
    analyzedAt: report.analyzedAt,
    total: report.summary.total,
    found: report.summary.found,
    embedded: report.summary.embedded,
    missing: report.summary.missing,
    approximated: report.summary.approximated,
    missingFamilies: report.missingFamilies.slice(0, 30),
    embeddedFonts: report.embeddedFonts.slice(0, 30),
  };
}
