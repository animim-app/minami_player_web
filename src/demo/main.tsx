import { createTheme, ThemeProvider } from '@mui/material/styles';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';

import type { Locale } from '../player/i18n';
import MinamiPlayer, { type MinamiPlayerProps } from '../player/MinamiPlayer';
import './demo.css';

const theme = createTheme({ palette: { mode: 'dark' } });

function load<T>(key: string): T | undefined {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

/** The player keeps volume and equalizer itself; the other choices are the host page's to remember. */
function remember(key: string, patch: object) {
  localStorage.setItem(key, JSON.stringify({ ...load<object>(key), ...patch }));
}

function Demo() {
  const [locale, setLocale] = useState<Locale>(() => load<Locale>('demo_locale') ?? (navigator.language.startsWith('tr') ? 'tr' : 'en'));
  const choose = (next: Locale) => {
    localStorage.setItem('demo_locale', JSON.stringify(next));
    setLocale(next);
  };
  const [prefs] = useState(() => load<MinamiPlayerProps['prefs']>('demo_player_prefs'));
  const [subtitlePrefs] = useState(() => load<MinamiPlayerProps['subtitlePrefs']>('demo_subtitle_prefs'));

  return (
    <main>
      <h1>Minami Player</h1>
      <p>
        {(['en', 'tr'] as const).map((code) => (
          <button key={code} type="button" aria-pressed={locale === code} onClick={() => choose(code)}>{code.toUpperCase()}</button>
        ))}
      </p>
      <MinamiPlayer
        locale={locale}
        src="https://stream.mux.com/BV3YZtogl89mg9VcNBhhnHm02Y34zI1nlMuMQfAbl3dM/highest.mp4"
        assUrl="/demo/sample.ass"
        opening={[5, 20]}
        episode={{ title: 'Sample video', subtitle: 'Episode 1', fansub: { name: 'Subtitle group', translators: 'Translation: Jane\nTiming: John' } }}
        prefs={prefs}
        onPrefsChange={(patch) => remember('demo_player_prefs', patch)}
        subtitlePrefs={subtitlePrefs}
        onSubtitlePrefsChange={(patch) => remember('demo_subtitle_prefs', patch)}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <Demo />
    </ThemeProvider>
  </StrictMode>,
);
