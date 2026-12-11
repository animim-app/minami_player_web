'use client';

import { useEffect, useRef } from 'react';

/** The frame under the pointer, taken from a muted second element that is only ever paused and seeked. */
export function SeekPreview({ url, time, cors }: { url: string; time: number; cors: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const wanted = useRef(time);
  wanted.current = time;

  // One seek at a time; the latest pointer position is picked up when it lands.
  const seek = () => {
    const video = ref.current;
    if (video && video.readyState >= 1 && !video.seeking && Math.abs(video.currentTime - wanted.current) > 0.5) {
      video.currentTime = wanted.current;
    }
  };
  useEffect(seek);

  return <video crossOrigin={cors ? 'anonymous' : undefined} ref={ref} className="minami-seek-frame" src={url} muted playsInline preload="auto" onLoadedMetadata={seek} onSeeked={seek} />;
}
