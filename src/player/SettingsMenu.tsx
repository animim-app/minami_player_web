'use client';

import { type Strings, useStrings } from './i18n';
import IconButton, { type IconButtonProps } from '@mui/material/IconButton';
import { Menu } from '@videojs/react';
import { type ReactNode, useState } from 'react';
import {
  MdAspectRatio, MdChat, MdEqualizer, MdFlip, MdFullscreen, MdHighQuality, MdSettings, MdSkipNext, MdSubtitles, MdWbSunny,
} from 'react-icons/md';

import type { AssFontOption } from './ass/fonts';

import { MenuChevron } from '../videojs/ui/menu-chevron';
import { PlaybackRateSubmenu } from '../videojs/ui/playback-rate-submenu';
import { QualityMenu } from '../videojs/ui/quality-menu';
import { RadioItem } from '../videojs/ui/radio-item';
import '../videojs/styles/video/neutral.css';
import '../videojs/styles/buttons.css';
import '../videojs/styles/menus.css';
import '../videojs/styles/popups.css';
import '../videojs/video/skin.css';
import { EQ_BANDS, EQ_PRESETS, type Equalizer } from './useEqualizer';
import { FontList } from './FontList';
import { Row } from './MenuRow';
import type { SubtitlePrefs } from './useAssSubtitles';

export interface PlayerPrefs {
  ambientLight: boolean;
  autoSkip: boolean;
  autoFullscreen: boolean;
  danmaku: boolean;
  ratio: 'default' | '4:3' | '16:9';
  flip: 'normal' | 'horizontal' | 'vertical';
}

export const ratios = (t: Strings) => [['default', t.ratioDefault], ['4:3', '4:3'], ['16:9', '16:9']] as const;
export const flips = (t: Strings) => [['normal', t.flipNormal], ['horizontal', t.flipHorizontal], ['vertical', t.flipVertical]] as const;
const SIZES = [0.8, 0.9, 1, 1.1, 1.2];
const SPACINGS = [-1, 0, 1, 2, 3];
const LINES = [1, 1.2, 1.4, 1.6];
const MAX_OUTLINE = 7;

type Option = readonly [string, string];

function Sub({ label, value, icon, header = true, onOpenChange, children }: {
  label: string; value?: ReactNode; icon?: ReactNode; header?: boolean; onOpenChange?: (open: boolean) => void; children: ReactNode;
}) {
  return (
    <Menu.Root onOpenChange={onOpenChange}>
      <Menu.Trigger className="media-menu-trigger-item">
        {icon && <span className="minami-menu-icon">{icon}</span>}
        <span>{label}</span>
        <span className="media-menu-hint">
          <span className="media-menu-hint-label">{value}</span>
          <MenuChevron />
        </span>
      </Menu.Trigger>
      <Menu.Content className="media-menu-content">
        {header && (
          <>
            <Menu.Item className="media-menu-back-item">
              <MenuChevron back />
              <span>{label}</span>
            </Menu.Item>
            <Menu.Separator className="media-menu-separator" />
          </>
        )}
        {children}
      </Menu.Content>
    </Menu.Root>
  );
}

function Choice({ label, icon, hint, value, options, onChange }: {
  label: string; icon?: ReactNode; hint?: string; value: string; options: readonly Option[]; onChange: (value: string) => void;
}) {
  return (
    <Sub label={label} icon={icon} value={hint ?? options.find(([v]) => v === value)?.[1]}>
      <Menu.RadioGroup className="media-menu-radio-group" value={value} onValueChange={onChange}>
        {options.map(([v, text]) => (
          <RadioItem key={v} value={v}><span>{text}</span></RadioItem>
        ))}
      </Menu.RadioGroup>
    </Sub>
  );
}

function Toggle({ label, icon, checked, disabled, onChange }: {
  label: string; icon?: ReactNode; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <Menu.CheckboxItem className="media-menu-radio-item minami-toggle" checked={checked} disabled={disabled} onCheckedChange={onChange}>
      {icon && <span className="minami-menu-icon">{icon}</span>}
      <span className="minami-toggle-label">{label}</span>
      <span className="minami-switch" data-on={checked || undefined} />
    </Menu.CheckboxItem>
  );
}

type Rgb = SubtitlePrefs['textColor'];
const CHANNELS = [['r', 'red', '#ff5252'], ['g', 'green', '#4caf50'], ['b', 'blue', '#2196f3']] as const;

/** The colour picker: a tab each for the text and the outline, one slider per channel. */
function ColorPicker({ prefs, onChange }: { prefs: SubtitlePrefs; onChange: (patch: Partial<SubtitlePrefs>) => void }) {
  const t = useStrings();
  const [tab, setTab] = useState<'textColor' | 'outlineColor'>('textColor');
  const color: Rgb = prefs[tab];
  const rgb = `rgb(${color.r}, ${color.g}, ${color.b})`;

  return (
    <div className="minami-picker">
      <div className="minami-tabs">
        {([['textColor', t.textColor], ['outlineColor', t.outlineColor]] as const).map(([key, label]) => (
          <button key={key} type="button" className="minami-tab" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      <div className="minami-swatch" style={{ background: rgb, color: color.r + color.g + color.b > 380 ? '#000' : '#fff' }}>{rgb}</div>
      {CHANNELS.map(([channel, label, tint]) => (
        <label key={channel} className="minami-band">
          <span>{t[label]}</span>
          <input
            type="range" min={0} max={255} value={color[channel]} style={{ accentColor: tint }}
            onChange={(e) => onChange({ [tab]: { ...color, [channel]: Number(e.target.value) } })}
          />
          <em>{color[channel]}</em>
        </label>
      ))}
    </div>
  );
}

interface Page {
  id: string;
  label: string;
  hint?: string;
  value?: string;
  options?: readonly Option[];
  select?: (value: string) => void;
}

// The subtitle settings.
function SubtitleMenu({ prefs, onChange, fonts }: {
  prefs: SubtitlePrefs; onChange: (patch: Partial<SubtitlePrefs>) => void; fonts: AssFontOption[];
}) {
  const t = useStrings();
  // The theme's menu only nests one level, so each setting is a page inside this one submenu.
  const [open, setOpen] = useState<string | null>(null);
  const unique = fonts.filter((f, i) => fonts.findIndex((o) => o.label.toLowerCase() === f.label.toLowerCase()) === i);

  const pages: Page[] = [
    { id: 'font', label: t.font, hint: fonts.find((f) => f.path === prefs.fontPath)?.label ?? '' },
    { id: 'size', label: t.size, value: String(prefs.fontScale), options: SIZES.map((v) => [String(v), `${Math.round(v * 100)}%`] as const), select: (v) => onChange({ fontScale: Number(v) }) },
    { id: 'spacing', label: t.letterSpacing, value: String(prefs.letterSpacing), options: SPACINGS.map((v) => [String(v), `${v}px`] as const), select: (v) => onChange({ letterSpacing: Number(v) }) },
    { id: 'line', label: t.lineSpacing, value: String(prefs.lineHeight), options: LINES.map((v) => [String(v), String(v)] as const), select: (v) => onChange({ lineHeight: Number(v) }) },
    { id: 'outline', label: t.outline, hint: `${prefs.outlinePx}px` },
    { id: 'shadow', label: t.shadow, value: prefs.backgroundBox ? 'on' : 'off', options: [['off', t.off], ['on', t.on]], select: (v) => onChange({ backgroundBox: v === 'on' }) },
    { id: 'color', label: t.color },
  ];
  const page = pages.find((p) => p.id === open);

  return (
    <Sub label={t.subtitleSettings} icon={<MdSubtitles />} value={t.edit} header={!page} onOpenChange={() => setOpen(null)}>
      {page ? (
        <>
          <Row className="media-menu-back-item" onClick={() => setOpen(null)}>
            <MenuChevron back />
            <span>{page.label}</span>
          </Row>
          <Menu.Separator className="media-menu-separator" />
          {page.id === 'outline' && (
            <label className="minami-band">
              <span>{t.thickness}</span>
              <input
                type="range" min={0} max={MAX_OUTLINE} step={1} value={prefs.outlinePx} aria-valuetext={`${prefs.outlinePx} px`}
                onChange={(e) => onChange({ outlinePx: Number(e.target.value) })}
              />
              <em>{prefs.outlinePx} px</em>
            </label>
          )}
          {page.id === 'color' && <ColorPicker prefs={prefs} onChange={onChange} />}
          {page.id === 'font' && <FontList fonts={unique} value={prefs.fontPath} onChange={(fontPath) => onChange({ fontPath })} />}
          {page.options?.map(([value, text]) => (
            <Menu.CheckboxItem key={value} className="media-menu-radio-item minami-option" checked={value === page.value} onCheckedChange={() => page.select!(value)}>
              <span>{text}</span>
            </Menu.CheckboxItem>
          ))}
        </>
      ) : (
        <>
          <Toggle label={t.showSubtitles} checked={prefs.visible} onChange={(visible) => onChange({ visible })} />
          <Toggle label={t.embeddedStyle} checked={prefs.useEmbeddedAssStyle} onChange={(useEmbeddedAssStyle) => onChange({ useEmbeddedAssStyle })} />
          {/* The style options only exist while the file's own style is off. */}
          {!prefs.useEmbeddedAssStyle && pages.map((p) => (
            <Row key={p.id} className="media-menu-trigger-item" onClick={() => setOpen(p.id)}>
              <span>{p.label}</span>
              <span className="media-menu-hint">
                <span className="media-menu-hint-label">{p.hint ?? p.options?.find(([v]) => v === p.value)?.[1]}</span>
                <MenuChevron />
              </span>
            </Row>
          ))}
        </>
      )}
    </Sub>
  );
}

function EqualizerMenu({ eq }: { eq: Equalizer }) {
  const t = useStrings();
  const bands = [{ key: 'preamp', label: 'Preamp', value: eq.state.preamp, min: -12, max: 3 }, ...EQ_BANDS.map((hz, i) => ({
    key: String(i), label: hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`, value: eq.state.bands[i], min: -6, max: 6,
  }))];

  return (
    <Sub label={t.equalizer} icon={<MdEqualizer />} value={eq.state.enabled ? t.eqPresets[eq.state.preset] ?? t.custom : t.off}>
      {eq.blocked && <p className="minami-empty">{t.equalizerBlocked}</p>}
      <Toggle label={t.enabled} checked={eq.state.enabled} onChange={eq.setEnabled} />
      {/* Checkbox items, not radio ones: choosing a radio item closes the submenu and the bands are still being tuned. */}
      {EQ_PRESETS.map((p) => (
        <Menu.CheckboxItem key={p.id} className="media-menu-radio-item minami-option" checked={p.id === eq.state.preset} onCheckedChange={() => eq.setPreset(p.id)}>
          <span>{t.eqPresets[p.id]}</span>
        </Menu.CheckboxItem>
      ))}
      <Menu.Separator className="media-menu-separator" />
      {bands.map((band) => (
        <label key={band.key} className="minami-band">
          <span>{band.label}</span>
          <input
            type="range" min={band.min} max={band.max} step={1} value={band.value}
            onChange={(e) => eq.setBand(band.key, Number(e.target.value))}
          />
          <em>{band.value > 0 ? `+${band.value}` : band.value} dB</em>
        </label>
      ))}
    </Sub>
  );
}

export function SettingsMenu({ hasSubtitles, subtitle, onSubtitle, player, onPlayer, fonts, eq, qualities, quality, onQuality }: {
  /** MP4 renditions. HLS lists its own levels through the built-in quality menu. */
  qualities?: { label: string; url: string }[];
  quality: string;
  onQuality: (url: string) => void;
  /** Without a subtitle file there is nothing to set. */
  hasSubtitles: boolean;
  subtitle: SubtitlePrefs;
  onSubtitle: (patch: Partial<SubtitlePrefs>) => void;
  player: PlayerPrefs;
  onPlayer: (patch: Partial<PlayerPrefs>) => void;
  fonts: AssFontOption[];
  eq: Equalizer;
}) {
  const t = useStrings();
  return (
    <Menu.Root side="top" align="end">
      <Menu.Trigger
        render={(props) => (
          <IconButton {...(props as IconButtonProps)} color="inherit" className="minami-btn" aria-label={t.settings}>
            <MdSettings />
          </IconButton>
        )}
      />
      <Menu.Popup keepMounted className="media-popup media-popup-surface media-menu-popup media-menu-resizable-popup minami-menu">
        <Menu.Content className="media-menu-content">
          {qualities?.length ? (
            <Choice label={t.videoQuality} icon={<MdHighQuality />} value={quality} options={qualities.map((q) => [q.url, q.label] as const)} onChange={onQuality} />
          ) : <QualityMenu />}
          <PlaybackRateSubmenu />
          <Choice label={t.aspectRatio} icon={<MdAspectRatio />} value={player.ratio} options={ratios(t)} onChange={(v) => onPlayer({ ratio: v as PlayerPrefs['ratio'] })} />
          <Choice label={t.flip} icon={<MdFlip />} value={player.flip} options={flips(t)} onChange={(v) => onPlayer({ flip: v as PlayerPrefs['flip'] })} />
          {hasSubtitles && <SubtitleMenu prefs={subtitle} onChange={onSubtitle} fonts={fonts} />}
          <EqualizerMenu eq={eq} />
          <Menu.Separator className="media-menu-separator" />
          <Toggle label={t.ambientLight} icon={<MdWbSunny />} checked={player.ambientLight} onChange={(ambientLight) => onPlayer({ ambientLight })} />
          <Toggle label={t.autoSkip} icon={<MdSkipNext />} checked={player.autoSkip} onChange={(autoSkip) => onPlayer({ autoSkip })} />
          <Toggle label={t.autoFullscreen} icon={<MdFullscreen />} checked={player.autoFullscreen} onChange={(autoFullscreen) => onPlayer({ autoFullscreen })} />
          <Toggle label={t.danmaku} icon={<MdChat />} checked={player.danmaku} onChange={(danmaku) => onPlayer({ danmaku })} />
        </Menu.Content>
      </Menu.Popup>
    </Menu.Root>
  );
}
