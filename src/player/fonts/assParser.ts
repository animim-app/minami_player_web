const STYLE_SECTION_HEADERS = new Set(['[v4+ styles]', '[v4 styles]']);

export function parseAssUsedFonts(assText: string): string[] {
  const families = new Set<string>();
  const lines = assText.split(/\r?\n/);

  let inStyles = false;
  let inIgnoredSection = false;
  let formatFields: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('[') && line.endsWith(']')) {
      const section = line.toLowerCase();
      if (section === '[fonts]' || section === '[graphics]') {
        inIgnoredSection = true;
        inStyles = false;
        continue;
      }
      inIgnoredSection = false;
      inStyles = STYLE_SECTION_HEADERS.has(section);
      formatFields = [];
      continue;
    }

    if (inIgnoredSection) {
      continue;
    }

    if (inStyles) {
      if (/^format\s*:/i.test(line)) {
        const body = line.split(':').slice(1).join(':');
        formatFields = body.split(',').map((item) => item.trim().toLowerCase());
        continue;
      }

      if (/^style\s*:/i.test(line)) {
        const body = line.split(':').slice(1).join(':');
        const values = body.split(',').map((item) => item.trim());
        const fontIndex = formatFields.length
          ? formatFields.findIndex((item) => item === 'fontname')
          : 1;
        const safeIndex = fontIndex >= 0 ? fontIndex : 1;
        let family = (values[safeIndex] || '').trim();
        if (family) {
          // Remove leading @ (used in vertical typography like @Arial)
          if (family.startsWith('@')) {
            family = family.slice(1).trim();
          }
          if (family) {
            families.add(family);
          }
        }
        continue;
      }
    }

    // Inline ASS font tag: {\fnFamily Name} or {\fn@Family Name}
    if (
      line.includes('\\fn') ||
      line.includes('\\FN') ||
      line.includes('\\Fn') ||
      line.includes('\\fN')
    ) {
      const fnRegex = /\\fn([^\\}\r\n]+)/gi;
      let match: RegExpExecArray | null;
      while ((match = fnRegex.exec(line))) {
        let family = String(match[1] || '').trim();
        if (family.startsWith('@')) {
          family = family.slice(1).trim();
        }
        if (family) {
          families.add(family);
        }
      }
    }
  }

  return Array.from(families);
}

