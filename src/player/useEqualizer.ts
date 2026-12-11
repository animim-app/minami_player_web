'use client';

import { useEffect, useRef, useState } from 'react';

// An eight-band Web Audio equalizer, kept in localStorage.
export const EQ_BANDS = [60, 170, 310, 600, 1000, 3000, 6000, 12000];

export const EQ_PRESETS = [
  { id: 'flat', label: 'Varsayılan', preamp: 0, bands: [0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass-boost', label: 'Aksiyon', preamp: -1, bands: [5, 4, 3, 1, 0, -1, -2, -3] },
  { id: 'vocal', label: 'Diyalog odaklı', preamp: 0, bands: [-3, -1, 0, 2, 4, 3, 1, -1] },
  { id: 'treble-boost', label: 'Tiz', preamp: 0, bands: [-4, -2, -1, 0, 1, 3, 5, 6] },
  { id: 'cinema', label: 'Sinema', preamp: 1, bands: [3, 2, 1, 0, 1, 3, 4, 3] },
];

const STORAGE_KEY = 'minami_audio_eq_v1';

interface EqState {
  enabled: boolean;
  preset: string;
  preamp: number;
  bands: number[];
}

const OFF: EqState = { enabled: false, preset: 'flat', preamp: 0, bands: EQ_BANDS.map(() => 0) };

function load(): EqState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved) return OFF;
    // Bands are stored keyed by frequency.
    return {
      enabled: Boolean(saved.enabled),
      preset: saved.preset || 'flat',
      preamp: Number(saved.preamp) || 0,
      bands: EQ_BANDS.map((hz) => Number(saved.bands?.[hz]) || 0),
    };
  } catch {
    return OFF;
  }
}

interface Graph {
  context: AudioContext;
  filters: BiquadFilterNode[];
  gain: GainNode;
}

// A media element can be wired to Web Audio only once in its life.
const graphs = new WeakMap<HTMLMediaElement, Graph>();

function graphFor(video: HTMLMediaElement): Graph {
  let graph = graphs.get(video);
  if (graph) return graph;
  const context = new AudioContext();
  const filters = EQ_BANDS.map((hz) => {
    const filter = context.createBiquadFilter();
    filter.type = 'peaking';
    filter.frequency.value = hz;
    filter.Q.value = 1;
    return filter;
  });
  const gain = context.createGain();
  const last = filters.reduce<AudioNode>((from, filter) => from.connect(filter), context.createMediaElementSource(video));
  last.connect(gain).connect(context.destination);
  graph = { context, filters, gain };
  graphs.set(video, graph);
  return graph;
}

/** Web Audio outputs silence for media from another origin that was loaded without CORS, and cannot be undone. */
function readable(video: HTMLMediaElement) {
  if (video.crossOrigin !== null) return true;
  const src = video.currentSrc;
  return !src || src.startsWith('blob:') || src.startsWith('data:') || new URL(src, location.href).origin === location.origin;
}

export function useEqualizer(video: HTMLVideoElement | null) {
  const [state, setState] = useState<EqState>(OFF);
  const loaded = useRef(false);

  useEffect(() => {
    setState(load());
  }, []);

  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true;
      return;
    }
    const bands = Object.fromEntries(EQ_BANDS.map((hz, i) => [hz, state.bands[i]]));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, bands }));
  }, [state]);

  useEffect(() => {
    // The audio is only rerouted once the equalizer is wanted: a source without CORS goes silent through Web Audio.
    if (!video || (!graphs.has(video) && (!state.enabled || !readable(video)))) return;
    const { context, filters, gain } = graphFor(video);
    filters.forEach((filter, i) => (filter.gain.value = state.enabled ? state.bands[i] : 0));
    gain.gain.value = state.enabled ? 10 ** (state.preamp / 20) : 1;
    const resume = () => void context.resume();
    resume();
    video.addEventListener('play', resume);
    return () => video.removeEventListener('play', resume);
  }, [video, state]);

  return {
    state,
    blocked: Boolean(video) && !readable(video!),
    setEnabled: (enabled: boolean) => setState((s) => ({ ...s, enabled })),
    setPreset: (id: string) => {
      const preset = EQ_PRESETS.find((p) => p.id === id);
      if (preset) setState({ enabled: true, preset: id, preamp: preset.preamp, bands: preset.bands });
    },
    setBand: (key: string, value: number) =>
      setState((s) => ({
        enabled: true,
        preset: 'custom',
        preamp: key === 'preamp' ? value : s.preamp,
        bands: s.bands.map((v, i) => (String(i) === key ? value : v)),
      })),
  };
}

export type Equalizer = ReturnType<typeof useEqualizer>;
