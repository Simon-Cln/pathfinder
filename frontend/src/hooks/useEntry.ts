'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Account } from '@/hooks/useAccount';
import type { SavedCv } from '@/hooks/useSavedCv';
import type { Phase } from '@/hooks/useWorkspace';
import type { ServiceHealth } from '@/lib/api';
import { textFile } from '@/lib/files';
import type { UserSettings } from '@/lib/types';

const NO_ACCOUNT = 'pathfinder:no-account';

interface EntryInput {
  account: Account;
  settings: UserSettings;
  savedCv: SavedCv | null;
  /** `undefined` while unknown, `null` when the service cannot be reached. */
  health: ServiceHealth | null | undefined;
  phase: Phase;
  error: string | null;
  analyze: (file: File) => void;
}

/**
 * What a person sees on opening the app, before any offer.
 *
 * - An account comes first: someone not signed in is asked, once, and may decline (`gate`).
 * - Someone who has answered the questions and has a remembered CV goes straight to their
 *   space: the CV is read again without being asked, once. The `opening` screen covers that
 *   wait, and the moment before the page knows who is there.
 * - The public home page is shown only on request (`landing`).
 */
export function useEntry({ account, settings, savedCv, health, phase, error, analyze }: EntryInput) {
  const [landing, setLanding] = useState(false);
  const [resume, setResume] = useState<'idle' | 'running' | 'done'>('idle');
  // Stored answers only exist in the browser: nothing is decided before the page has mounted.
  const [mounted, setMounted] = useState(false);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      setDeclined(window.localStorage.getItem(NO_ACCOUNT) === '1');
    } catch {
      // storage disabled: the question is asked at each visit
    }
  }, []);

  const declineAccount = useCallback(() => {
    setDeclined(true);
    try {
      window.localStorage.setItem(NO_ACCOUNT, '1');
    } catch {
      // storage disabled
    }
  }, []);

  const gate = account.available && account.ready && !account.email && !declined;
  const returning = settings.onboarded && savedCv !== null && !landing && !gate;

  useEffect(() => {
    if (resume !== 'idle' || !returning || !health || phase !== 'home' || !savedCv) return;
    setResume('running');
    analyze(textFile(savedCv.name, savedCv.text));
  }, [resume, returning, health, phase, savedCv, analyze]);

  useEffect(() => {
    if (resume === 'running' && (phase === 'workspace' || error)) setResume('done');
  }, [resume, phase, error]);

  // An unreachable service ends the wait: the way in then says what is wrong.
  const opening =
    !mounted ||
    !account.ready ||
    (returning && resume !== 'done' && health !== null && phase !== 'workspace' && !error);

  return { landing, setLanding, gate, declineAccount, opening };
}
