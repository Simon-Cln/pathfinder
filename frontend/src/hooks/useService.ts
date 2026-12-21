'use client';

import { useCallback, useEffect, useState } from 'react';
import { getHealth, getRecentOffers, getSamples, refreshOffers, type SampleCv, type ServiceHealth } from '@/lib/api';
import type { OfferSummary } from '@/lib/types';

export interface ServiceState {
  /** `undefined` while checking, `null` when the API cannot be reached. */
  health: ServiceHealth | null | undefined;
  samples: SampleCv[];
  /** Most recently posted offers, for the ticker on the home screen. */
  recent: OfferSummary[];
  refreshing: boolean;
  /** Fetches the live offer sources again, then re-reads the status. */
  refresh: () => Promise<void>;
}

/** Asks the API whether it is up, what offers it serves, and for the sample CVs it ships. */
export function useService(): ServiceState {
  const [health, setHealth] = useState<ServiceHealth | null | undefined>(undefined);
  const [samples, setSamples] = useState<SampleCv[]>([]);
  const [recent, setRecent] = useState<OfferSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getHealth(), getSamples(), getRecentOffers()]).then(([status, list, offers]) => {
      if (cancelled) return;
      setHealth(status);
      setSamples(list);
      setRecent(offers);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshOffers();
    } catch {
      // Refused (asked less than a minute ago) or unreachable: the status below tells which.
    }
    const [status, offers] = await Promise.all([getHealth(), getRecentOffers()]);
    setHealth(status);
    setRecent(offers);
    setRefreshing(false);
  }, []);

  return { health, samples, recent, refreshing, refresh };
}
