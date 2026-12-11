/**
 * Detailed font usage analysis of an ASS/SSA script.
 *
 * `parseAssUsedFonts` (assParser.ts) only lists family names. This walks the dialogue too, so the
 * result also says which weight/style each font is wanted in, whether it is really used on screen
 * or only declared by a style, and which fonts the file ships itself in its [Fonts] section.
 */

export interface AssFontUsage {
  family: string;
  bold: boolean;
  italic: boolean;
  /** Names of the styles that declare this font (empty when only an override tag uses it). */
  styles: string[];
  /** Dialogue segments that render text with this font. 0 = declared by a style but never shown. */
  count: number;
  viaOverride: boolean;
}

export interface AssFontAnalysis {
  usages: AssFontUsage[];
  /** File names listed in the [Fonts] section (the fonts the script embeds). */
  embeddedFonts: string[];
  styleCount: number;
  dialogueCount: number;
}

interface StyleDef {
  name: string;
  family: string;
  bold: boolean;
  italic: boolean;
}

const MAX_TAG_BUDGET = 2_000_000;

function cleanFamily(raw: string): string {
  let family = raw.trim();
  if (family.startsWith('@')) family = family.slice(1).trim(); // vertical writing prefix
  return family;
}

function isTruthyFlag(raw: string | undefined): boolean {
  const v = (raw ?? '').trim();
  return v === '-1' || v === '1' || v.toLowerCase() === 'true';
}

function splitFormat(line: string): string[] {
  return line
    .slice(line.indexOf(':') + 1)
    .split(',')
    .map((s) => s.trim().toLowerCase());
}

/** Value of a `\b` tag: 0 = off, 1 = on, >=100 is a weight (bold from 600 up). */
function boldFromTag(raw: string, current: boolean, styleDefault: boolean): boolean {
  if (raw === '') return styleDefault;
  const n = Number(raw);
  if (!Number.isFinite(n)) return current;
  if (n === 0) return false;
  if (n === 1) return true;
  return n >= 600;
}

export function analyzeAssFonts(text: string): AssFontAnalysis {
  const lines = text.split(/\r?\n/);
  const styles = new Map<string, StyleDef>();
  const embedded: string[] = [];
  const usageMap = new Map<string, AssFontUsage>();

  let section = '';
  let styleFormat: string[] = [];
  let eventFormat: string[] = [];
  let dialogueCount = 0;
  let tagBudget = MAX_TAG_BUDGET;

  const touch = (family: string, bold: boolean, italic: boolean): AssFontUsage => {
    const key = `${family.toLowerCase()}|${bold ? 1 : 0}|${italic ? 1 : 0}`;
    let usage = usageMap.get(key);
    if (!usage) {
      usage = { family, bold, italic, styles: [], count: 0, viaOverride: false };
      usageMap.set(key, usage);
    }
    return usage;
  };

  // Pass 1 collects styles and embedded fonts; dialogue needs the finished style table
  const dialogueLines: string[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.toLowerCase();
      continue;
    }

    if (section === '[fonts]') {
      const m = /^fontname\s*:\s*(.+)$/i.exec(line);
      if (m) embedded.push(m[1].trim());
      continue;
    }
    if (section === '[graphics]') continue;

    if (section === '[v4+ styles]' || section === '[v4 styles]') {
      if (/^format\s*:/i.test(line)) {
        styleFormat = splitFormat(line);
      } else if (/^style\s*:/i.test(line)) {
        const values = line.slice(line.indexOf(':') + 1).split(',').map((s) => s.trim());
        const idx = (name: string, fallback: number) => {
          const i = styleFormat.indexOf(name);
          return i >= 0 ? i : fallback;
        };
        const name = values[idx('name', 0)] || '';
        const family = cleanFamily(values[idx('fontname', 1)] || '');
        if (name && family) {
          styles.set(name.toLowerCase(), {
            name,
            family,
            bold: isTruthyFlag(values[idx('bold', 7)]),
            italic: isTruthyFlag(values[idx('italic', 8)]),
          });
        }
      }
      continue;
    }

    if (section === '[events]') {
      if (/^format\s*:/i.test(line)) eventFormat = splitFormat(line);
      else if (/^dialogue\s*:/i.test(line)) dialogueLines.push(line);
    }
  }

  // Every style declares its font, even if no line uses it (count stays 0 then)
  for (const style of styles.values()) {
    const usage = touch(style.family, style.bold, style.italic);
    if (!usage.styles.includes(style.name)) usage.styles.push(style.name);
  }

  const styleIdx = eventFormat.indexOf('style') >= 0 ? eventFormat.indexOf('style') : 3;
  const textIdx = eventFormat.indexOf('text') >= 0 ? eventFormat.indexOf('text') : 9;

  for (const line of dialogueLines) {
    dialogueCount++;
    // Text is the last field and may itself contain commas, so split at most textIdx times
    const body = line.slice(line.indexOf(':') + 1).trimStart();
    const parts: string[] = [];
    let rest = body;
    for (let i = 0; i < textIdx; i++) {
      const comma = rest.indexOf(',');
      if (comma === -1) break;
      parts.push(rest.slice(0, comma).trim());
      rest = rest.slice(comma + 1);
    }
    const styleName = parts[styleIdx] || 'Default';
    const base = styles.get(styleName.toLowerCase().replace(/^\*/, '')) || styles.get('default');
    if (!base) continue;

    let state = { ...base };
    let drawing = false;
    const textBody = rest;
    let cursor = 0;

    while (cursor < textBody.length) {
      const open = textBody.indexOf('{', cursor);
      const visible = open === -1 ? textBody.slice(cursor) : textBody.slice(cursor, open);
      // Visible text (ignoring line-break escapes and drawings) is rendered with the current state
      if (!drawing && visible.replace(/\\[Nnh]/g, '').trim()) {
        const usage = touch(state.family, state.bold, state.italic);
        usage.count++;
        if (state.family !== base.family || state.bold !== base.bold || state.italic !== base.italic) {
          usage.viaOverride = true;
        }
      }
      if (open === -1) break;
      const close = textBody.indexOf('}', open);
      const block = close === -1 ? textBody.slice(open + 1) : textBody.slice(open + 1, close);
      cursor = close === -1 ? textBody.length : close + 1;

      if (tagBudget-- <= 0) break;
      for (const tag of block.split('\\').slice(1)) {
        if (tagBudget-- <= 0) break;
        let m: RegExpExecArray | null;
        if ((m = /^fn(.*)$/i.exec(tag))) {
          const family = cleanFamily(m[1]);
          state = { ...state, family: family || base.family };
        } else if ((m = /^b(-?\d*)(?![a-z])/i.exec(tag)) && !/^bord|^blur|^be\d/i.test(tag)) {
          state = { ...state, bold: boldFromTag(m[1], state.bold, base.bold) };
        } else if ((m = /^i(-?\d*)(?![a-z])/i.exec(tag)) && !/^iclip/i.test(tag)) {
          state = { ...state, italic: m[1] === '' ? base.italic : m[1] !== '0' };
        } else if ((m = /^p(\d+)/i.exec(tag)) && !/^pos|^pbo/i.test(tag)) {
          drawing = Number(m[1]) > 0;
        } else if ((m = /^r(.*)$/i.exec(tag))) {
          const name = m[1].trim();
          const target = name ? styles.get(name.toLowerCase()) || base : base;
          state = { ...target };
        }
      }
    }
  }

  return {
    usages: Array.from(usageMap.values()),
    embeddedFonts: Array.from(new Set(embedded)),
    styleCount: styles.size,
    dialogueCount,
  };
}
