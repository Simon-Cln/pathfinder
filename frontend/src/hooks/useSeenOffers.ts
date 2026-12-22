'use client';

import { useEffect, useState } from 'react';
import type { Analysis } from '@/lib/types';

const KEY = 'pathfinder:seen-offers';
// Offers leave the catalogue after a few weeks; the memory of them does not need to outlive that.
const MAX_REMEMBERED = 3000;
const NOTHING_NEW = new Set<string>();

/**
 * Which offers of an analysis were not there the last time this browser ran one.
 * On the very first analysis everything is new, which says nothing: the set is then empty.
 */
export function useSeenOffers(analysis: Analysis | null): Set<string> {
  const [fresh, setFresh] = useState<{ analysis: Analysis; ids: Set<string> } | null>(null);

  useEffect(() => {
    if (!analysis) return;
    let seen: string[] = [];
    try {
      seen = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as string[];
    } catch {
      // unreadable or disabled storage: nothing is known as seen
    }
    const known = new Set(seen);
    const ids = analysis.matches.map((match) => match.id);
    setFresh({ analysis, ids: known.size ? new Set(ids.filter((id) => !known.has(id))) : NOTHING_NEW });
    try {
      const merged = [...new Set([...ids, ...seen])].slice(0, MAX_REMEMBERED);
      window.localStorage.setItem(KEY, JSON.stringify(merged));
    } catch {
      // storage disabled: every offer will look new again next time
    }
  }, [analysis]);

  return fresh && fresh.analysis === analysis ? fresh.ids : NOTHING_NEW;
}
