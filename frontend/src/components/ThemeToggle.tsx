'use client';

import { useSyncExternalStore } from 'react';
import { MoonIcon, SunIcon } from '@/components/icons';

type Theme = 'light' | 'dark';
const KEY = 'pathfinder:theme';
const listeners = new Set<() => void>();

function current(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function apply(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(KEY, theme);
  } catch {
    // storage disabled: the choice lasts for this page only
  }
  listeners.forEach((listener) => listener());
}

/** Flips the theme from anywhere (the command menu uses it). */
export function toggleTheme(): void {
  apply(current() === 'dark' ? 'light' : 'dark');
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, current, () => 'light');
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" className="icon-button" aria-label={next === 'dark' ? 'Passer au thème sombre' : 'Passer au thème clair'} onClick={() => apply(next)}>
      {theme === 'dark' ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
    </button>
  );
}
