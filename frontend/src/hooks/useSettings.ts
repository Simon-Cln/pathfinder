'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { UserSettings } from '@/lib/types';

const KEY = 'pathfinder:settings';
const EMPTY: UserSettings = {
  name: '',
  email: '',
  location: '',
  strictLocation: false,
  country: 'FR',
  internships: true,
  apprenticeships: true,
};
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedValue: UserSettings = EMPTY;

function read(): UserSettings {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // storage disabled: settings live for the session only
    return cachedValue;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedValue = raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
    } catch {
      cachedValue = EMPTY;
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

/** Name, email and what to look for (where, which contracts), kept in this browser only. */
export function useSettings(): [UserSettings, (next: UserSettings) => void] {
  const settings = useSyncExternalStore(subscribe, read, () => EMPTY);
  const save = useCallback((next: UserSettings) => {
    cachedValue = next;
    cachedRaw = JSON.stringify(next);
    try {
      window.localStorage.setItem(KEY, cachedRaw);
    } catch {
      // storage disabled: keep the in-memory copy
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [settings, save];
}
