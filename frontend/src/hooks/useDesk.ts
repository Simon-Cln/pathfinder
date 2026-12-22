'use client';

import { useCallback, useEffect, useState } from 'react';

export type WindowId = 'profile' | 'offer' | 'mixer' | 'ranking' | 'tracker';

export interface WindowState {
  open: boolean;
  x: number;
  y: number;
}

type Layout = Record<WindowId, WindowState>;

const KEY = 'pathfinder:desk:v5';
export const WINDOW_WIDTH: Record<WindowId, number> = {
  profile: 312,
  mixer: 312,
  ranking: 380,
  offer: 480,
  tracker: 340,
};
const MARGIN = 12;
const TOPBAR = 64;
/** Height the mixer needs; the profile window stops above it. */
export const MIXER_HEIGHT = 262;

/** Where windows start: the shortlist on the left, the offer on the right, the map in between. */
function defaults(): Layout {
  // Positions are relative to the desk, which starts under the top bar.
  const width = window.innerWidth;
  const height = window.innerHeight - TOPBAR;
  const beside = MARGIN + WINDOW_WIDTH.ranking + MARGIN;
  return {
    ranking: { open: true, x: MARGIN, y: MARGIN },
    offer: { open: true, x: width - WINDOW_WIDTH.offer - MARGIN, y: MARGIN },
    // Closed at first, so the map has room; they open beside the shortlist.
    profile: { open: false, x: beside, y: MARGIN },
    mixer: { open: false, x: beside, y: Math.max(MARGIN + 200, height - MIXER_HEIGHT - MARGIN - 64) },
    tracker: { open: false, x: beside + 40, y: MARGIN + 40 },
  };
}

function clamp(id: WindowId, state: WindowState): WindowState {
  return {
    ...state,
    x: Math.min(Math.max(0, state.x), Math.max(0, window.innerWidth - 80)),
    y: Math.min(Math.max(0, state.y), Math.max(0, window.innerHeight - TOPBAR - 60)),
  };
}

function load(): Layout {
  const base = defaults();
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Layout> | null;
    if (stored) {
      for (const id of Object.keys(base) as WindowId[]) {
        if (stored[id]) base[id] = clamp(id, { ...base[id], ...stored[id] });
      }
    }
  } catch {
    // unreadable or disabled storage: start from the default layout
  }
  return base;
}

/** Windows of the desk: which are open, where they sit, which is on top. Remembered per browser. */
export function useDesk() {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [order, setOrder] = useState<WindowId[]>(['profile', 'mixer', 'ranking', 'tracker', 'offer']);

  // The layout depends on the window size, which only exists in the browser.
  useEffect(() => setLayout(load()), []);

  useEffect(() => {
    if (!layout) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(layout));
    } catch {
      // storage disabled: the layout lasts for this page only
    }
  }, [layout]);

  const focus = useCallback((id: WindowId) => {
    setOrder((current) => (current[current.length - 1] === id ? current : [...current.filter((w) => w !== id), id]));
  }, []);

  const move = useCallback((id: WindowId, x: number, y: number) => {
    setLayout((current) => (current ? { ...current, [id]: clamp(id, { ...current[id], x, y }) } : current));
  }, []);

  const setOpen = useCallback(
    (id: WindowId, open: boolean) => {
      setLayout((current) => (current ? { ...current, [id]: { ...current[id], open } } : current));
      if (open) focus(id);
    },
    [focus],
  );

  const toggle = useCallback(
    (id: WindowId) => {
      setLayout((current) => (current ? { ...current, [id]: { ...current[id], open: !current[id].open } } : current));
      focus(id);
    },
    [focus],
  );

  const reset = useCallback(() => setLayout(defaults()), []);

  return { layout, order, focus, move, setOpen, toggle, reset };
}
