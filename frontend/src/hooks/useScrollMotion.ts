'use client';

import { useEffect } from 'react';

/**
 * Motion tied to scrolling, for a page that is read top to bottom.
 *
 * - Elements with the class `reveal` get `data-revealed` the first time they enter the view.
 * - `<html data-scroll>` says where the reader is going: `top`, `down` or `up`, so a bar can
 *   step aside on the way down and come back on the way up.
 * - `--scroll` on `<html>` is the distance scrolled, in pixels, for slow background drift.
 *
 * Everything is undone when the page that asked for it goes away.
 */
export function useScrollMotion(): void {
  useEffect(() => {
    const root = document.documentElement;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.revealed = '';
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.08 },
    );
    document.querySelectorAll('.reveal').forEach((node) => observer.observe(node));

    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      // A few pixels of tolerance: a trackpad at rest still jitters.
      if (y < 8) root.dataset.scroll = 'top';
      else if (y > last + 4) root.dataset.scroll = 'down';
      else if (y < last - 4) root.dataset.scroll = 'up';
      last = y;
      if (!still) root.style.setProperty('--scroll', String(Math.round(y)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.scroll;
      root.style.removeProperty('--scroll');
    };
  }, []);
}
