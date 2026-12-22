'use client';

import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'pathfinder:cv';

export interface SavedCv {
  name: string;
  text: string;
}

let cachedRaw: string | null = null;
let cachedValue: SavedCv | null = null;
const listeners = new Set<() => void>();

function read(): SavedCv | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return cachedValue;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedValue = raw ? (JSON.parse(raw) as SavedCv) : null;
    } catch {
      cachedValue = null;
    }
  }
  return cachedValue;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/**
 * The text of the last CV analysed, kept in this browser so it does not have to be dropped
 * again (and synced to the person's account when they are signed in).
 */
export function useSavedCv() {
  const cv = useSyncExternalStore(subscribe, read, () => null);

  const save = useCallback((next: SavedCv | null) => {
    try {
      if (next) window.localStorage.setItem(KEY, JSON.stringify(next));
      else window.localStorage.removeItem(KEY);
    } catch {
      // storage disabled or full: the CV is simply not remembered
    }
    listeners.forEach((listener) => listener());
  }, []);

  return { cv, save };
}
