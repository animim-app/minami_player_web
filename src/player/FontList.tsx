'use client';

import { useStrings } from './i18n';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MdCheck } from 'react-icons/md';

import type { AssFontOption } from './ass/fonts';

import { Row } from './MenuRow';

const ROW = 32;
const VISIBLE = 8;
const loaded = new Set<string>();

// A private family name, so a preview never takes over a font the page or the subtitles already use.
const previewFamily = (font: AssFontOption) => `minami-preview-${font.path}`;

/**
 * The font page. There are hundreds of fonts, so only the rows in view exist, and a font file is fetched only once its
 * row has been on screen for a moment.
 */
export function FontList({ fonts, value, onChange }: { fonts: AssFontOption[]; value: string; onChange: (path: string) => void }) {
  const t = useStrings();
  const [search, setSearch] = useState('');
  const [scroll, setScroll] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const query = search.trim().toLocaleLowerCase(t.code);
  const matches = fonts.filter((f) => f.label.toLocaleLowerCase(t.code).includes(query));
  const start = Math.max(0, Math.floor(scroll / ROW) - 2);
  const rows = matches.slice(start, start + VISIBLE + 4);
  const visibleKey = rows.map((f) => f.path).join('|');

  // Opens on the chosen font.
  useLayoutEffect(() => {
    const index = fonts.findIndex((f) => f.path === value);
    if (list.current && index > 0) list.current.scrollTop = (index - 3) * ROW;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      for (const font of rows) {
        if (loaded.has(font.path)) continue;
        loaded.add(font.path);
        new FontFace(previewFamily(font), `url(${JSON.stringify(font.path)})`)
          .load()
          .then((face) => document.fonts.add(face))
          .catch(() => loaded.delete(font.path));
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [visibleKey]);

  return (
    <>
      <input
        type="search" className="minami-search" placeholder={t.searchFontPlaceholder} aria-label={t.searchFont} autoComplete="off" value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setScroll(0);
          if (list.current) list.current.scrollTop = 0;
        }}
      />
      <div ref={list} className="minami-fonts" onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
        <div style={{ position: 'relative', height: matches.length * ROW }}>
          {rows.map((font, i) => (
            <Row
              key={font.path} role="menuitemradio" checked={font.path === value} onClick={() => onChange(font.path)}
              style={{ position: 'absolute', top: (start + i) * ROW, left: 0, right: 0, height: ROW }}
            >
              <span style={{ fontFamily: `${JSON.stringify(previewFamily(font))}, sans-serif` }}>{font.label}</span>
              {font.path === value && <MdCheck />}
            </Row>
          ))}
        </div>
      </div>
      {!matches.length && <p className="minami-empty">{t.noFont}</p>}
    </>
  );
}
