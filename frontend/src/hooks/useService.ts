'use client';

import { useCallback, useEffect, useState } from 'react';
import { getHealth, getSamples, refreshOffers, type SampleCv, type ServiceHealth } from '@/lib/api';

export interface ServiceState {
  /** `undefined` while checking, `null` when the API cannot be reached. */
  health: ServiceHealth | null | undefined;
  samples: SampleCv[];
  refreshing: boolean;
  /** Fetches the live offer sources again, then re-reads the status. */
  refresh: () => Promise<void>;
}

/** Asks the API whether it is up, what offers it serves, and for the sample CVs it ships. */
export function useService(): ServiceState {
  const [health, setHealth] = useState<ServiceHealth | null | undefined>(undefined);
  const [samples, setSamples] = useState<SampleCv[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getHealth(), getSamples()]).then(([status, list]) => {
      if (cancelled) return;
      setHealth(status);
      setSamples(list);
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
    setHealth(await getHealth());
    setRefreshing(false);
  }, []);

  return { health, samples, refreshing, refresh };
}
