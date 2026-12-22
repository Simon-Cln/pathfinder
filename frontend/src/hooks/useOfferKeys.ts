'use client';

import { useEffect } from 'react';
import type { DetailTab } from '@/components/workspace/OfferDetail';
import type { Match } from '@/lib/types';

interface OfferKeys {
  /** Offers in the order the user sees them. */
  offers: Match[];
  selected: Match | null;
  onSelect: (id: string) => void;
  onTab: (tab: DetailTab) => void;
  onWriteLetter: (match: Match) => void;
  onFilter: () => void;
}

/**
 * Keyboard for a set of offers: J/K or arrows move, / filters, 1-4 switch section, L writes the
 * letter, O opens the posting. Never fires while typing in a field or when a dialog is open.
 */
export function useOfferKeys({ offers, selected, onSelect, onTab, onWriteLetter, onFilter }: OfferKeys): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[data-dialog-open]')) return;
      const target = event.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        if (event.key === 'Escape') target.blur();
        return;
      }
      const index = offers.findIndex((match) => match.id === selected?.id);
      const move = (delta: number) => {
        if (offers.length === 0) return;
        const next = index === -1 ? 0 : Math.min(offers.length - 1, Math.max(0, index + delta));
        event.preventDefault();
        onSelect(offers[next].id);
      };
      switch (event.key) {
        case 'j':
        case 'ArrowDown':
          return move(1);
        case 'k':
        case 'ArrowUp':
          return move(-1);
        case '/':
          event.preventDefault();
          return onFilter();
        case '1':
          return onTab('match');
        case '2':
          return onTab('prepare');
        case '3':
          return onTab('letter');
        case '4':
          return onTab('offer');
        case 'l':
          if (selected) {
            onTab('letter');
            onWriteLetter(selected);
          }
          return;
        case 'o':
          if (selected?.url) window.open(selected.url, '_blank', 'noopener,noreferrer');
          return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [offers, selected, onSelect, onTab, onWriteLetter, onFilter]);
}
