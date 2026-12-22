'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { ProfileEdits } from '@/lib/types';

const KEY = 'pathfinder:profile';
export const NO_EDITS: ProfileEdits = { name: '', headline: '', education: '', addSkills: [], removeSkills: [] };
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedValue: ProfileEdits = NO_EDITS;

function read(): ProfileEdits {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return cachedValue;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedValue = raw ? { ...NO_EDITS, ...(JSON.parse(raw) as Partial<ProfileEdits>) } : NO_EDITS;
    } catch {
      cachedValue = NO_EDITS;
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
 * What the person corrected on their profile: it wins over what is read from the CV, at every
 * analysis. Kept in the browser (and in the account when signed in).
 */
export function useProfileEdits(): [ProfileEdits, (next: ProfileEdits) => void] {
  const edits = useSyncExternalStore(subscribe, read, () => NO_EDITS);
  const save = useCallback((next: ProfileEdits) => {
    cachedValue = next;
    cachedRaw = JSON.stringify(next);
    try {
      window.localStorage.setItem(KEY, cachedRaw);
    } catch {
      // storage disabled: the corrections last for this page only
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [edits, save];
}
