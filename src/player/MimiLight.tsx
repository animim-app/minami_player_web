'use client';

import { useEffect, useRef } from 'react';

const UPDATE_MS = 75;
const SATURATION = 1.65;
const BRIGHTNESS = 1.25;

/**
 * MiMiLight: colours the page around the player from the current frame (background, overlay and shadow). A glow drawn
 * inside the player's box would be cut off by a wrapper with `overflow: hidden`.
 */
export function MimiLight({ video }: { video: HTMLVideoElement | null }) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!video || !marker.current) return;
    const root = document.documentElement;
    const frame = marker.current.parentElement!;
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 9;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    const overlay = document.createElement('div');
    overlay.className = 'minami-mimilight-overlay';
    document.body.appendChild(overlay);

    const paint = (rgb: number[]) => {
      const average = (rgb[0] + rgb[1] + rgb[2]) / 3;
      const colour = rgb
        .map((value) => Math.round(Math.max(0, Math.min(255, (average + (value - average) * SATURATION) * BRIGHTNESS))))
        .join(', ');
      const c = (alpha: number) => `rgba(${colour}, ${alpha})`;
      root.style.setProperty('--minami-mimilight-bg', `radial-gradient(1700px 980px at 50% 12%, ${c(0.58)} 0%, ${c(0.3)} 33%, rgba(8, 10, 14, 0.93) 74%), linear-gradient(180deg, ${c(0.22)} 0%, rgba(8, 10, 14, 0.96) 61%)`);
      root.classList.add('minami-mimilight-active');
      document.body.classList.add('minami-mimilight-active');
      overlay.style.background = `radial-gradient(1280px 720px at 50% 8%, ${c(0.52)} 0%, ${c(0.22)} 34%, transparent 72%), radial-gradient(1080px 560px at 50% 94%, ${c(0.32)} 0%, transparent 73%)`;
      frame.style.boxShadow = `0 0 110px ${c(0.62)}, 0 0 220px ${c(0.36)}, 0 0 340px ${c(0.2)}`;
      frame.style.transition = 'box-shadow 120ms linear';
    };

    // A source without CORS headers cannot be read back; the glow then pulses in red.
    let readable = Boolean(context);
    const timer = setInterval(() => {
      // The page is out of sight in fullscreen.
      if (document.fullscreenElement) return;
      if (readable && video.readyState >= 2 && video.videoWidth > 0) {
        try {
          context!.drawImage(video, 0, 0, 16, 9);
          const { data } = context!.getImageData(0, 0, 16, 9);
          const sum = [0, 0, 0];
          for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4] += data[i];
          paint(sum.map((value) => value / (data.length / 4)));
          return;
        } catch {
          readable = false;
        }
      }
      const pulse = (Math.sin((performance.now() / 1000) * 1.8) + 1) / 2;
      paint([210 + pulse * 30, 52 + pulse * 8, 52 + pulse * 8]);
    }, UPDATE_MS);

    return () => {
      clearInterval(timer);
      overlay.remove();
      frame.style.boxShadow = '';
      frame.style.transition = '';
      root.classList.remove('minami-mimilight-active');
      document.body.classList.remove('minami-mimilight-active');
      root.style.removeProperty('--minami-mimilight-bg');
    };
  }, [video]);

  return <span ref={marker} hidden />;
}
