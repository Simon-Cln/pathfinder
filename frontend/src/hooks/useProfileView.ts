'use client';

import { useCallback, useEffect, useState } from 'react';

const HASH = '#profil';

/**
 * Whether the profile page is shown. It has its own address (`#profil`), so the browser's back
 * button leaves it and the open analysis, which lives in memory, survives the visit.
 */
export function useProfileView() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const follow = () => setOpen(window.location.hash === HASH);
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  const show = useCallback(() => {
    window.location.hash = HASH;
  }, []);
  const close = useCallback(() => {
    window.history.replaceState(null, '', window.location.pathname);
    setOpen(false);
  }, []);

  return { open, show, close };
}
