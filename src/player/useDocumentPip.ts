'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { keepFieldKeys } from './MenuRow';

interface DocumentPictureInPicture {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}

const api = () => (window as unknown as { documentPictureInPicture?: DocumentPictureInPicture }).documentPictureInPicture;

/** Chrome and Edge on desktop. Elsewhere the browser's own video picture-in-picture is used, without subtitles. */
export const supportsDocumentPip = () => typeof window !== 'undefined' && Boolean(api());

/**
 * Copies the page's styles into the other window and keeps them in step: Material UI adds rules while the player runs,
 * some of them without touching the DOM, so the rules are compared rather than the elements.
 */
function mirrorStyles(target: Document) {
  const style = target.createElement('style');
  target.head.appendChild(style);
  const linked = new Set<string>();
  const sync = () => {
    let css = '';
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        css += Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n') + '\n';
      } catch {
        // A stylesheet from another origin cannot be read, only linked again.
        if (!sheet.href || linked.has(sheet.href)) continue;
        linked.add(sheet.href);
        const link = target.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        target.head.appendChild(link);
      }
    }
    if (style.textContent !== css) style.textContent = css;
  };
  sync();
  const timer = setInterval(sync, 500);
  return () => clearInterval(timer);
}

// The player listens for its shortcuts on the page's document, so key presses in the small window are repeated there.
function forwardKeys(from: Window) {
  const forward = (e: KeyboardEvent) => {
    const target = e.target as Element;
    // Fields keep their keys, and a focused button or slider keeps the ones that work it.
    if (target.closest('input[type="search"], input[type="text"], textarea, [contenteditable="true"]')) return;
    if (target.closest('button, a, input, [role="slider"], [role^="menu"]') && /^( |Enter|Arrow|Escape|Tab)/.test(e.key)) return;
    const copy = new KeyboardEvent(e.type, e);
    if (!document.body.dispatchEvent(copy)) e.preventDefault();
  };
  from.addEventListener('keydown', forward);
  from.addEventListener('keyup', forward);
}

/**
 * A hidden tab gets no animation frames, which would stall the menus and sliders in the small window, so while it is
 * open the page's requests go to that window. Returns the way back.
 */
function borrowFrames(from: Window) {
  const { requestAnimationFrame, cancelAnimationFrame } = window;
  window.requestAnimationFrame = from.requestAnimationFrame.bind(from);
  window.cancelAnimationFrame = from.cancelAnimationFrame.bind(from);
  return () => Object.assign(window, { requestAnimationFrame, cancelAnimationFrame });
}

/**
 * Moves `host`, the element the whole player is drawn into, to a picture-in-picture window and back. Moving the element
 * rather than drawing the player again keeps the video playing, with its subtitles and controls.
 */
export function useDocumentPip(host: HTMLElement, home: { current: HTMLElement | null }) {
  const [view, setView] = useState<Window | null>(null);
  const open = useRef<Window | null>(null);
  const opening = useRef(false);

  const toggle = useCallback(async () => {
    if (open.current) {
      open.current.close();
      return;
    }
    if (opening.current) return;
    opening.current = true;
    try {
      const { width, height } = host.getBoundingClientRect();
      const small = await api()!.requestWindow({ width: 480, height: Math.round((480 * height) / width) || 270 });
      const stop = mirrorStyles(small.document);
      small.document.documentElement.lang = document.documentElement.lang;
      small.document.body.className = 'minami-pip';
      // The page keeps its place while the player is away.
      if (home.current) home.current.style.minHeight = `${height}px`;
      small.document.body.appendChild(host);
      keepFieldKeys(small);
      forwardKeys(small);
      const returnFrames = borrowFrames(small);
      small.addEventListener('pagehide', () => {
        stop();
        returnFrames();
        open.current = null;
        home.current?.appendChild(host);
        if (home.current) home.current.style.minHeight = '';
        setView(null);
      });
      open.current = small;
      setView(small);
    } catch {
      // The browser refused, e.g. without a click or key press behind the request.
    } finally {
      opening.current = false;
    }
  }, [host, home]);

  useEffect(() => () => open.current?.close(), []);

  return { view, toggle };
}
