'use client';

import { useEffect, useRef } from 'react';
import { ArrowLeftIcon } from '@/components/icons';
import { ScoreRing } from '@/components/score';
import { daysAgo } from '@/lib/format';
import { CONTRACT_LABELS, STATUSES } from '@/lib/shortlist';
import type { Match, Tracking } from '@/lib/types';

// Beyond this the rail is no longer a shortlist: the full ranking is one click away.
const MAX_CARDS = 30;

interface OfferRailProps {
  /** Offers, best first. */
  matches: Match[];
  selectedId: string | null;
  tracking: Tracking;
  /** Offers the filters left out. */
  leftOut: number;
  /** Space kept free on the right, for the offer window. */
  right: number;
  onSelect: (id: string) => void;
  onViewAll: () => void;
}

/** The offers as a row of cards that scrolls sideways: the ones worth applying to first. */
export default function OfferRail({ matches, selectedId, tracking, leftOut, right, onSelect, onViewAll }: OfferRailProps) {
  const track = useRef<HTMLOListElement>(null);
  const cards = matches.slice(0, MAX_CARDS);
  const worth = matches.filter((match) => tracking.shortlisted.has(match.id)).length;
  const fresh = matches.filter((match) => tracking.fresh.has(match.id)).length;
  const firstMargin = cards.findIndex((match) => !tracking.shortlisted.has(match.id));

  // The selected card stays in view when the selection moves from the keyboard or the map.
  useEffect(() => {
    track.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [selectedId]);

  const scroll = (direction: 1 | -1) => {
    const node = track.current;
    node?.scrollBy({ left: direction * node.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section className="rail" style={{ right }} aria-label="Offers">
      <header className="rail-head">
        <h2>
          {worth > 0 ? 'Worth applying to' : 'No strong fit today — the closest offers'}
          {worth > 0 && <span className="numeric">{worth}</span>}
        </h2>
        {fresh > 0 && <span className="new-mark">{fresh} new</span>}
        {leftOut > 0 && <span className="rail-note">{leftOut} left out by your filters</span>}
        <div className="rail-tools">
          <button type="button" className="icon-button" aria-label="Previous offers" onClick={() => scroll(-1)}>
            <ArrowLeftIcon className="h-4 w-4" />
          </button>
          <button type="button" className="icon-button" aria-label="Next offers" onClick={() => scroll(1)}>
            <ArrowLeftIcon className="h-4 w-4 rotate-180" />
          </button>
          <button type="button" className="ghost-button" onClick={onViewAll}>
            View all <span className="numeric">{matches.length}</span>
          </button>
        </div>
      </header>
      <ol ref={track} className="rail-track">
        {cards.map((match, index) => {
          const status = tracking.applications[match.id]?.status;
          const margin = !tracking.shortlisted.has(match.id);
          return (
            <li key={match.id} className={index === firstMargin && worth > 0 ? 'rail-item rail-item-break' : 'rail-item'}>
              {index === firstMargin && worth > 0 && <span className="rail-break">On the margin</span>}
              <button
                type="button"
                className={[
                  'rail-card',
                  match.id === selectedId ? 'rail-card-active' : '',
                  margin ? 'rail-card-margin' : '',
                ].join(' ')}
                aria-current={match.id === selectedId}
                onClick={() => onSelect(match.id)}
              >
                <span className="rail-card-top">
                  <span className="numeric">{String(index + 1).padStart(2, '0')}</span>
                  {tracking.fresh.has(match.id) && <span className="new-mark">New</span>}
                  <ScoreRing score={match.score} size="small" />
                </span>
                <span className="rail-card-title">{match.title}</span>
                <span className="rail-card-meta">{[match.company, match.location].filter(Boolean).join(' · ')}</span>
                <span className="rail-card-foot">
                  <span>
                    {status
                      ? STATUSES.find((item) => item.key === status)?.label
                      : (CONTRACT_LABELS[match.contract] ?? match.source)}
                  </span>
                  <span className="numeric">{daysAgo(match.posted_at)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
