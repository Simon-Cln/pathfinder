'use client';

import { useCallback, useEffect, useState } from 'react';

const KEY = 'pathfinder:request';

/** What the user is looking for, in their own words. Remembered in this browser. */
export function useRequest(): [string, (next: string) => void] {
  const [request, setRequest] = useState('');
  useEffect(() => {
    const read = () => {
      try {
        setRequest(window.localStorage.getItem(KEY) ?? '');
      } catch {
        // storage disabled: the request lasts for this page only
      }
    };
    read();
    // Also fired when a signed-in person's saved copy is loaded.
    window.addEventListener('storage', read);
    return () => window.removeEventListener('storage', read);
  }, []);
  const save = useCallback((next: string) => {
    setRequest(next);
    try {
      if (next) window.localStorage.setItem(KEY, next);
      else window.localStorage.removeItem(KEY);
    } catch {
      // storage disabled
    }
  }, []);
  return [request, save];
}
