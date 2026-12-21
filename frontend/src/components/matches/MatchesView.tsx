'use client';

import { useMemo, useState } from 'react';
import MatchCard from '@/components/matches/MatchCard';
import type { Analysis, Breakdown, Match } from '@/lib/types';

type SortKey = 'score' | keyof Breakdown;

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

export default function MatchesView({ analysis, busy, onGenerateLetter, onGoToDashboard }: MatchesViewProps) {
  const [sort, setSort] = useState<SortKey>('score');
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
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {matches.map((match) => (
          <MatchCard key={match.id} match={match} busy={busy} onGenerateLetter={onGenerateLetter} />
        ))}
      </div>
    </div>
  );
}
