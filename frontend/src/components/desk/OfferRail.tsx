'use client';

import { useEffect, useRef } from 'react';
import { ArrowLeftIcon } from '@/components/icons';
import { ScoreRing } from '@/components/score';
import { daysAgo } from '@/lib/format';
import { CONTRACT_LABELS, STATUSES } from '@/lib/shortlist';
import type { Match, Tracking } from '@/lib/types';

// Beyond this the rail is no longer a shortlist: the full ranking is one click away.
const MAX_CARDS = 30;

/** What to say first about an offer: what speaks for it, else what speaks against it. */
function mainReason(match: Match): string {
  return (match.reasons.find((reason) => reason.tone === 'positive') ?? match.reasons[0])?.text ?? '';
}

interface OfferRailProps {
  /** Offers, best first. */
  matches: Match[];
  selectedId: string | null;
  tracking: Tracking;
  /** Offers the filters left out. */
  /** The things the user asked for, and how many offers name each. */
  terms: { term: string; offers: number }[];
  /** Space kept free on the right, for the offer window. */
  right: number;
  onSelect: (id: string) => void;
  onViewAll: () => void;
}

/** The offers as a row of cards that scrolls sideways: the ones worth applying to first. */
export default function OfferRail({
  matches,
  selectedId,
  tracking,
  terms,
  right,
  onSelect,
  onViewAll,
}: OfferRailProps) {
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
    <section className="rail" style={{ right }} aria-label="Offres">
      <header className="rail-head">
        <h2>
          {worth > 0 ? 'À candidater' : 'Pas de forte correspondance aujourd’hui : les offres les plus proches'}
        </h2>
        {fresh > 0 && <span className="new-mark">{fresh} {fresh > 1 ? 'nouvelles' : 'nouvelle'}</span>}
        {terms.map(({ term, offers }) => (
          <span
            key={term}
            className={offers > 0 ? 'rail-term' : 'rail-term rail-term-none'}
            title={
              offers > 0
                ? `${offers} des offres affichées citent « ${term} »`
                : `Aucune offre ne cite « ${term} » : le classement montre les plus proches par le sens`
            }
          >
            {term}
            {offers === 0 && <span>· aucune offre</span>}
          </span>
        ))}
        <div className="rail-tools">
          <button type="button" className="icon-button" aria-label="Offres précédentes" onClick={() => scroll(-1)}>
            <ArrowLeftIcon className="h-4 w-4" />
          </button>
          <button type="button" className="icon-button" aria-label="Offres suivantes" onClick={() => scroll(1)}>
            <ArrowLeftIcon className="h-4 w-4 rotate-180" />
          </button>
          <button type="button" className="ghost-button" onClick={onViewAll}>
            Tout voir
          </button>
        </div>
      </header>
      <ol ref={track} className="rail-track">
        {cards.map((match, index) => {
          const status = tracking.applications[match.id]?.status;
          const margin = !tracking.shortlisted.has(match.id);
          return (
            <li key={match.id} className={index === firstMargin && worth > 0 ? 'rail-item rail-item-break' : 'rail-item'}>
              {index === firstMargin && worth > 0 && <span className="rail-break">À la marge</span>}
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
                  <span className="rail-rank numeric">{String(index + 1).padStart(2, '0')}</span>
                  <span className="rail-kind">{CONTRACT_LABELS[match.contract] ?? match.source}</span>
                  {tracking.fresh.has(match.id) && <span className="new-mark">Nouvelle</span>}
                  <ScoreRing score={match.score} />
                </span>
                <span className="rail-card-title">{match.title}</span>
                <span className="rail-card-meta">
                  <span className="truncate">{[match.company, match.location].filter(Boolean).join(' · ')}</span>
                </span>
                {match.required_skills.length > 0 ? (
                  <span className="rail-chips">
                    {match.matched_skills.slice(0, 3).map((skill) => (
                      <span key={skill} className="rail-chip rail-chip-have">
                        {skill}
                      </span>
                    ))}
                    {match.matched_skills.length === 0 && (
                      <span className="rail-chip">{match.missing_skills[0]}</span>
                    )}
                    {match.required_skills.length > Math.max(1, Math.min(3, match.matched_skills.length)) && (
                      <span className="rail-chip-more numeric">
                        {match.matched_skills.length} sur {match.required_skills.length}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="rail-reason">{mainReason(match)}</span>
                )}
                <span className="rail-card-foot">
                  <span className={status ? 'rail-stage' : undefined}>
                    {status ? STATUSES.find((item) => item.key === status)?.label : match.source}
                  </span>
                  <span className="numeric">{daysAgo(match.posted_at)}</span>
                </span>
                <span className="rail-meter" aria-hidden="true">
                  <span style={{ width: `${Math.round(match.score * 100)}%` }} />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
