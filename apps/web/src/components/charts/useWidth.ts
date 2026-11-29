import { useEffect, useRef, useState } from 'react';

/** Tracks an element's rendered width so SVG charts keep crisp, unscaled text. */
export const useWidth = <T extends HTMLElement>(fallback = 640) => {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(200, Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
};
