'use client';

import { useMemo, useState } from 'react';
import { BoltIcon, ExternalLinkIcon } from '@/components/icons';
import MatchCard, { ReasonItem, ScoreRing } from '@/components/matches/MatchCard';
import { shortDate } from '@/lib/format';
import type { Analysis, Breakdown, Match } from '@/lib/types';

type SortKey = 'score' | keyof Breakdown;
type Layout = 'table' | 'cards';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'score', label: 'Overall match' },
  { key: 'skills', label: 'Skills coverage' },
  { key: 'semantic', label: 'Closeness in meaning' },
  { key: 'text', label: 'Shared keywords' },
];

interface MatchesViewProps {
  analysis: Analysis | null;
  busy: boolean;
  onGenerateLetter: (match: Match) => void;
  onGoToDashboard: () => void;
}

/** The first thing to say about an offer: what speaks for it, else what speaks against it. */
function mainReason(match: Match) {
  return match.reasons.find((reason) => reason.tone === 'positive') ?? match.reasons[0];
}

function MatchesTable({ matches, busy, onGenerateLetter }: Pick<MatchesViewProps, 'busy' | 'onGenerateLetter'> & { matches: Match[] }) {
  return (
    <div className="table-wrap">
      <table className="matches-table">
        <thead>
          <tr>
            <th scope="col">Match</th>
            <th scope="col">Offer</th>
            <th scope="col">Location</th>
            <th scope="col">Posted</th>
            <th scope="col">Why</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {matches.map((match) => {
            const reason = mainReason(match);
            return (
              <tr key={match.id}>
                <td>
                  <ScoreRing score={match.score} size="small" />
                </td>
                <td>
                  <div className="font-medium text-[--text-primary]">{match.title}</div>
                  <div className="text-[--text-secondary]">{match.company}</div>
                </td>
                <td>{match.location || '–'}</td>
                <td className="numeric whitespace-nowrap">{shortDate(match.posted_at) || '–'}</td>
                <td>
                  {reason && (
                    <ul>
                      <ReasonItem reason={reason} />
                    </ul>
                  )}
                </td>
                <td>
                  <div className="flex justify-end gap-1">
                    {match.url && (
                      <a
                        className="icon-button"
                        href={match.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View the offer: ${match.title}`}
                        title="View offer"
                      >
                        <ExternalLinkIcon className="h-4 w-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      disabled={busy}
                      aria-label={`Generate a cover letter for ${match.title}`}
                      title="Generate a cover letter template"
                      onClick={() => onGenerateLetter(match)}
                    >
                      <BoltIcon className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function MatchesView({ analysis, busy, onGenerateLetter, onGoToDashboard }: MatchesViewProps) {
  const [sort, setSort] = useState<SortKey>('score');
  const [layout, setLayout] = useState<Layout>('table');
  const matches = useMemo(() => {
    // A signal that is absent for an offer sorts last.
    const value = (match: Match) => (sort === 'score' ? match.score : (match.breakdown[sort] ?? -1));
    return [...(analysis?.matches ?? [])].sort((a, b) => value(b) - value(a) || b.score - a.score);
  }, [analysis, sort]);

  if (!analysis || matches.length === 0) {
    return (
      <div>
        <h1 className="heading-1 mb-8">Your Matches</h1>
        <div className="card empty-state">
          <h2 className="heading-3">{analysis ? 'No matching internship' : 'No matches yet'}</h2>
          <p className="body">
            {analysis ? analysis.message : 'Upload your CV in the dashboard and your ranked internships will appear here.'}
          </p>
          <button type="button" className="button" onClick={onGoToDashboard}>
            {analysis ? 'Analyse another CV' : 'Upload a CV'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="heading-1 mb-1">Your Matches</h1>
          <p className="body">
            {matches.length} internships ranked for your {analysis.domain.domain} profile
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="segmented" role="group" aria-label="Layout">
            {(['table', 'cards'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={layout === option}
                className={layout === option ? 'segmented-item segmented-item-active' : 'segmented-item'}
                onClick={() => setLayout(option)}
              >
                {option === 'table' ? 'Table' : 'Cards'}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-[--text-secondary]">
            Sort by
            <select className="input w-auto" value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
              {SORTS.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {layout === 'table' ? (
        <MatchesTable matches={matches} busy={busy} onGenerateLetter={onGenerateLetter} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {matches.map((match) => (
            <MatchCard key={match.id} match={match} busy={busy} onGenerateLetter={onGenerateLetter} />
          ))}
        </div>
      )}
    </div>
  );
}
