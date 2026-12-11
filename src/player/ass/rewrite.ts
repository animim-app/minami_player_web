// ASS style rewriting: forces a font, or replaces the file's styles with the viewer's choices.

export interface AssStyleState {
  useEmbeddedAssStyle: boolean;
  fontScale: number;
  letterSpacing: number;
  lineHeight: number;
  outlinePx: number;
  backgroundBox: boolean;
  textColor: { r: number; g: number; b: number };
  outlineColor: { r: number; g: number; b: number };
}

export function createAssRewriters(assStyleStateRef: { current: AssStyleState }, activeAssFontFamily: string) {
        const toAssHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0').toUpperCase();
        const toAssColor = (rgb: { r: number; g: number; b: number }) => `&H00${toAssHex(rgb.b)}${toAssHex(rgb.g)}${toAssHex(rgb.r)}`;

        const forceAssFontFamily = (src: string, forcedFamily: string) => {
          try {
            const lines = src.split(/\r?\n/);
            const out: string[] = [];
            const styleRe = /^Style\s*:\s*(.*)$/i;
            const formatRe = /^Format\s*:\s*(.*)$/i;
            let styleFieldOrder: string[] | null = null;

            for (let line of lines) {
              const fmt = line.match(formatRe);
              if (fmt) {
                styleFieldOrder = fmt[1].split(',').map((s) => s.trim());
                out.push(line);
                continue;
              }

              const styleMatch = line.match(styleRe);
              if (styleMatch) {
                const parts = styleMatch[1].split(',');
                const fallbackIndex = 1;
                const idxFontName = styleFieldOrder
                  ? styleFieldOrder.findIndex((name) => name.toLowerCase() === 'fontname')
                  : fallbackIndex;
                const idxBold = styleFieldOrder
                  ? styleFieldOrder.findIndex((name) => name.toLowerCase() === 'bold')
                  : 7;
                const targetIdx = idxFontName >= 0 ? idxFontName : fallbackIndex;

                if (parts[targetIdx] !== undefined) {
                  parts[targetIdx] = forcedFamily;
                }
                if (idxBold >= 0 && parts[idxBold] !== undefined) {
                  parts[idxBold] = '0';
                }

                line = `Style: ${parts.join(',')}`;
              }

              // Replace inline font tags too (e.g. {\fnGeorgia}).
              line = line.replace(/\\fn[^\\}]+/gi, `\\fn${forcedFamily}`);
              line = line.replace(/\\b-?\d+/gi, '\\b0');
              out.push(line);
            }

            return out.join('\n');
          } catch {
            return src;
          }
        };

        const sanitizeAssForCustomStyle = (src: string) => {
          try {
            const resolvedFontFamily = activeAssFontFamily;

            const assFontScale = Math.max(0.5, Math.min(3, assStyleStateRef.current.fontScale || 1));
            const letterSpacing = Number.isFinite(assStyleStateRef.current.letterSpacing)
              ? assStyleStateRef.current.letterSpacing
              : 0;
            const effectiveOutline = assStyleStateRef.current.outlinePx || 0;
            const shadowDepth = assStyleStateRef.current.backgroundBox
              ? Math.max(0.5, Number((effectiveOutline * 0.6).toFixed(2)))
              : 0;
            const textAssColor = toAssColor(assStyleStateRef.current.textColor);
            const outlineAssColor = toAssColor(assStyleStateRef.current.outlineColor);

            const lines = src.split(/\r?\n/);
            const out: string[] = [];
            const styleRe = /^Style\s*:\s*(.*)$/i;
            const formatRe = /^Format\s*:\s*(.*)$/i;
            let styleFieldOrder: string[] | null = null;

            for (let line of lines) {
              const fmt = line.match(formatRe);
              if (fmt) {
                styleFieldOrder = fmt[1].split(',').map(s => s.trim());
                out.push(line);
                continue;
              }
              const m = line.match(styleRe);
              if (m) {
                const body = m[1];
                const parts = body.split(',');
                const getIndex = (name: string, fallback: number) => {
                  if (styleFieldOrder) {
                    const idx = styleFieldOrder.findIndex(n => n.toLowerCase() === name.toLowerCase());
                    return idx >= 0 ? idx : fallback;
                  }
                  return fallback;
                };

                const idxFontName = getIndex('Fontname', 1);
                const idxFontsize = getIndex('Fontsize', 2);
                const idxPrimaryColour = getIndex('PrimaryColour', 3);
                const idxSecondaryColour = getIndex('SecondaryColour', 4);
                const idxOutlineColour = getIndex('OutlineColour', 5);
                const idxBackColour = getIndex('BackColour', 6);
                const idxBold = getIndex('Bold', 7);
                const idxSpacing = getIndex('Spacing', 13);
                const idxBorderStyle = getIndex('BorderStyle', 15);
                const idxOutline = getIndex('Outline', 16);
                const idxShadow = getIndex('Shadow', 17);

                if (parts[idxFontName] !== undefined) {
                  parts[idxFontName] = resolvedFontFamily;
                }
                if (parts[idxFontsize] !== undefined) {
                  const rawSize = Number(parts[idxFontsize]);
                  if (!Number.isNaN(rawSize) && rawSize > 0) {
                    parts[idxFontsize] = String(Math.max(1, rawSize * assFontScale));
                  }
                }
                if (parts[idxPrimaryColour] !== undefined) parts[idxPrimaryColour] = textAssColor;
                if (parts[idxSecondaryColour] !== undefined) parts[idxSecondaryColour] = textAssColor;
                if (parts[idxOutlineColour] !== undefined) parts[idxOutlineColour] = outlineAssColor;
                if (parts[idxBackColour] !== undefined) parts[idxBackColour] = outlineAssColor;
                if (parts[idxBold] !== undefined) parts[idxBold] = '0';
                if (parts[idxSpacing] !== undefined) parts[idxSpacing] = `${letterSpacing}`;
                if (parts[idxBorderStyle] !== undefined) parts[idxBorderStyle] = '1';
                if (parts[idxOutline] !== undefined) parts[idxOutline] = `${effectiveOutline}`;
                if (parts[idxShadow] !== undefined) parts[idxShadow] = `${shadowDepth}`;

                line = 'Style: ' + parts.join(',');
                out.push(line);
                continue;
              }

              // Neutralize inline tags so custom style options stay authoritative.
              line = line.replace(/\\b-?\d+/gi, '\\b0');
              line = line.replace(/\\fs(\d+(?:\.\d+)?)/gi, (_, size) => {
                const n = Number(size);
                if (Number.isNaN(n) || n <= 0) return `\\fs${size}`;
                return `\\fs${Math.max(1, Math.round(n * assFontScale))}`;
              });
              line = line.replace(/\\bord-?\d+(?:\.\d+)?/gi, `\\bord${effectiveOutline}`);
              line = line.replace(/\\shad-?\d+(?:\.\d+)?/gi, `\\shad${shadowDepth}`);
              line = line.replace(/\\blur\d+(?:\.\d+)?/gi, '');
              line = line.replace(/\\fsp-?\d+(?:\.\d+)?/gi, `\\fsp${letterSpacing}`);
              line = line.replace(/\\fn[^\\}]+/gi, '');
              line = line.replace(/\\[1234]?c&H[0-9A-Fa-f]+&/gi, '');
              line = line.replace(/\\alpha&H[0-9A-Fa-f]+&/gi, '');
              line = line.replace(/\\q\d+/gi, '');

              out.push(line);
            }

            return out.join('\n');
          } catch (e) {
            return src; // fallback to original
          }
        };

  return { forceAssFontFamily, sanitizeAssForCustomStyle };
}

const CJK_RUN = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f]+/g;

/**
 * With a custom style the chosen font applies to every style. Only the Japanese and Chinese characters, which most fonts
 * lack, are drawn with the fallback font; replacing the whole style (fixAssCjkStyles) would override the viewer's choice.
 */
export function fallbackCjkRuns(src: string, cjkFamily: string) {
  return src.replace(/^(Dialogue:(?:[^,\n]*,){9})(.*)$/gm, (_, head: string, text: string) =>
    head + text
      .split(/(\{[^}]*\})/)
      .map((part, i) => (i % 2 ? part : part.replace(CJK_RUN, `{\\fn${cjkFamily}}$&{\\fn}`)))
      .join(''));
}
