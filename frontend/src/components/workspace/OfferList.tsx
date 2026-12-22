'use client';

import { type RefObject, useEffect, useRef } from 'react';
import { SearchIcon } from '@/components/icons';
import { ScoreRing } from '@/components/score';
import { daysAgo } from '@/lib/format';
import { describeExcluded, STATUSES } from '@/lib/shortlist';
import type { Match, Tracking } from '@/lib/types';

export type SortKey = 'score' | 'skills' | 'recent';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'score', label: 'Best match' },
  { key: 'skills', label: 'Skills' },
  { key: 'recent', label: 'Newest' },
];

interface OfferListProps {
  matches: Match[];
  total: number;
  selectedId: string | null;
  query: string;
  sort: SortKey;
  filterRef: RefObject<HTMLInputElement | null>;
  tracking: Tracking;
  /** Offers left out by the filters, by reason. */
  excluded: Record<string, number>;
  onQuery: (query: string) => void;
  onSort: (sort: SortKey) => void;
  onSelect: (id: string) => void;
}

/** What to say first about an offer: what speaks for it, else what speaks against it. */
function mainReason(match: Match): string {
  return (match.reasons.find((reason) => reason.tone === 'positive') ?? match.reasons[0])?.text ?? '';
}

export default function OfferList({
  matches,
  total,
  selectedId,
  query,
  sort,
  filterRef,
  tracking,
  excluded,
  onQuery,
  onSort,
  onSelect,
}: OfferListProps) {
  const list = useRef<HTMLUListElement>(null);

  // Keep the selected row in view when the selection moves from the keyboard.
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  const worth = matches.filter((match) => tracking.shortlisted.has(match.id));
  const fresh = matches.filter((match) => tracking.fresh.has(match.id)).length;
  const left = Object.values(excluded).reduce((sum, count) => sum + count, 0);
  // The two groups only make sense in ranking order.
  const grouped = sort === 'score' && !query.trim();
  const firstMargin = grouped ? matches.findIndex((match) => !tracking.shortlisted.has(match.id)) : -1;

  return (
    <section className="pane list-pane" aria-label="Ranked offers">
      <header className="list-head">
        <label className="filter">
          <SearchIcon className="h-4 w-4" />
          <span className="sr-only">Filter the offers</span>
          <input
            ref={filterRef}
            type="search"
            placeholder="Filter by title, company, city, skill…"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
          />
          <kbd>/</kbd>
        </label>
        <div className="list-tools">
          <p className="muted">
            {matches.length === total ? (
              <>
                <strong className="numeric">{worth.length}</strong> to apply to
                {fresh > 0 && (
                  <>
                    {' · '}
                    <span className="numeric">{fresh}</span> new
                  </>
                )}
              </>
            ) : (
              <>
                <span className="numeric">{matches.length}</span> of {total} offers
              </>
            )}
          </p>
          <div className="segmented" role="group" aria-label="Sort">
            {SORTS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={sort === key}
                className={sort === key ? 'segmented-item segmented-item-active' : 'segmented-item'}
                onClick={() => onSort(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {matches.length === 0 ? (
        <p className="list-empty">No offer matches “{query}”.</p>
      ) : (
        <ul ref={list} className="offer-list">
          {grouped && worth.length === 0 && (
            <li className="list-group list-group-empty">
              No offer is a strong enough fit to be worth an application today. The closest ones are below.
            </li>
          )}
          {matches.map((match, index) => (
            <li key={match.id}>
              {grouped && index === 0 && worth.length > 0 && <p className="list-group">Worth applying to</p>}
              {grouped && index === firstMargin && (
                <p className="list-group">
                  On the margin <span className="numeric">{matches.length - firstMargin}</span>
                </p>
              )}
              <button
                type="button"
                className={match.id === selectedId ? 'offer-row offer-row-active' : 'offer-row'}
                aria-current={match.id === selectedId}
                onClick={() => onSelect(match.id)}
              >
                <ScoreRing score={match.score} size="small" />
                <span className="min-w-0">
                  <span className="offer-row-title">
                    {tracking.fresh.has(match.id) && <span className="new-mark">New</span>}
                    {match.title}
                  </span>
                  <span className="offer-row-meta">
                    {[match.company, match.location, daysAgo(match.posted_at)].filter(Boolean).join(' · ')}
                  </span>
                  <span className="offer-row-reason">
                    {tracking.applications[match.id]
                      ? `Application: ${STATUSES.find((s) => s.key === tracking.applications[match.id].status)?.label.toLowerCase()}`
                      : mainReason(match)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {left > 0 && (
        <p className="list-foot">
          <span className="numeric">{left}</span> offers left out: {describeExcluded(excluded)}. Change this in Settings.
        </p>
      )}
    </section>
  );
}
