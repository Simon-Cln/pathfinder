'use client';

import { useEffect, useState } from 'react';
import { getHealth, getSamples, type SampleCv, type ServiceHealth } from '@/lib/api';

export interface ServiceState {
  /** `undefined` while checking, `null` when the API cannot be reached. */
  health: ServiceHealth | null | undefined;
  samples: SampleCv[];
}

/** Asks the API once whether it is up, and for the sample CVs it ships. */
export function useService(): ServiceState {
  const [state, setState] = useState<ServiceState>({ health: undefined, samples: [] });
  useEffect(() => {
    let cancelled = false;
    Promise.all([getHealth(), getSamples()]).then(([health, samples]) => {
      if (!cancelled) setState({ health, samples });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
