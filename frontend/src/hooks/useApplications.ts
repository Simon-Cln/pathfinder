'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { Application, ApplicationStatus, Match } from '@/lib/types';

const KEY = 'pathfinder:applications';
const NONE: Record<string, Application> = {};
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedValue: Record<string, Application> = NONE;

function read(): Record<string, Application> {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // storage disabled: the list lasts for this page only
    return cachedValue;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedValue = raw ? (JSON.parse(raw) as Record<string, Application>) : NONE;
    } catch {
      cachedValue = NONE;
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

function write(next: Record<string, Application>): void {
  cachedValue = next;
  cachedRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(KEY, cachedRaw);
  } catch {
    // storage disabled: keep the in-memory copy
  }
  listeners.forEach((listener) => listener());
}

/**
 * The applications the user follows, by offer id. Kept in this browser only: enough of the offer
 * is copied so that an application stays readable after the offer has left the catalogue.
 */
export function useApplications() {
  const applications = useSyncExternalStore(subscribe, read, () => NONE);

  const setStatus = useCallback((offer: Pick<Match, 'id' | 'title' | 'company' | 'url'>, status: ApplicationStatus | null) => {
    const next = { ...read() };
    if (status === null) {
      delete next[offer.id];
    } else {
      next[offer.id] = {
        id: offer.id,
        title: offer.title,
        company: offer.company,
        url: offer.url,
        status,
        updated_at: new Date().toISOString(),
      };
    }
    write(next);
  }, []);

  return { applications, setStatus };
}
