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
  contracts: ['internship', 'apprenticeship'],
  experience: '',
  onboarded: false,
};
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedValue: UserSettings = EMPTY;

/** Settings saved before contracts became a list held two booleans instead. */
function migrate(stored: Record<string, unknown>): UserSettings {
  const merged = { ...EMPTY, ...stored } as UserSettings & { internships?: boolean; apprenticeships?: boolean };
  if (!Array.isArray(stored.contracts)) {
    const old = [merged.internships !== false && 'internship', merged.apprenticeships !== false && 'apprenticeship'];
    merged.contracts = old.filter((item): item is string => Boolean(item));
    // Someone who already had settings has, in effect, answered the first-visit questions.
    merged.onboarded = true;
  }
  delete merged.internships;
  delete merged.apprenticeships;
  return merged;
}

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
      cachedValue = raw ? migrate(JSON.parse(raw)) : EMPTY;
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
