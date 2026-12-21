import { BoltIcon, CheckIcon, ClockIcon, PinIcon } from '@/components/icons';
import { percent, scoreLevel } from '@/lib/format';
import type { Breakdown, Match } from '@/lib/types';

const SIGNALS: { key: keyof Breakdown; label: string; hint: string }[] = [
  { key: 'text', label: 'Content', hint: 'How closely the offer text matches your CV' },
  { key: 'skills', label: 'Skills', hint: 'Share of the required skills found in your CV' },
  { key: 'domain', label: 'Domain', hint: 'How well the offer fits your field' },
];

// Full class names, so Tailwind keeps them in the generated CSS.
const LEVEL_CLASS = { high: 'score-high', medium: 'score-medium', low: 'score-low' } as const;

export function ScoreRing({ score }: { score: number }) {
  const value = percent(score);
  return (
    <div className={`score-ring ${LEVEL_CLASS[scoreLevel(score)]}`} role="img" aria-label={`${value}% match`}>
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <circle className="score-ring-track" cx="20" cy="20" r="17" strokeWidth="3.5" />
        <circle
          className="score-ring-value"
          cx="20"
          cy="20"
          r="17"
          strokeWidth="3.5"
          pathLength={100}
          strokeDasharray={100}
          strokeDashoffset={100 - value}
        />
      </svg>
      <span className="score-ring-label">{value}</span>
    </div>
  );
}

function BreakdownBars({ breakdown }: { breakdown: Breakdown }) {
  return (
    <dl className="breakdown">
      {SIGNALS.map(({ key, label, hint }) => (
        <div key={key} title={hint}>
          <div className="flex items-center justify-between text-xs">
            <dt className="text-[--text-secondary]">{label}</dt>
            <dd className="text-[--text-primary]">{percent(breakdown[key])}%</dd>
          </div>
          <div className="breakdown-track">
            <div className="breakdown-value" style={{ width: `${percent(breakdown[key])}%` }} />
          </div>
        </div>
      ))}
    </dl>
  );
}

interface MatchCardProps {
  match: Match;
  onGenerateLetter: (match: Match) => void;
  busy?: boolean;
}

export default function MatchCard({ match, onGenerateLetter, busy = false }: MatchCardProps) {
  const matched = new Set(match.matched_skills);
  return (
    <article className="match-card">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h4 className="match-title">{match.title}</h4>
          <p className="match-meta">
            <span className="font-medium text-[--text-primary]">{match.company}</span>
            {match.location && (
              <span className="inline-flex items-center gap-1">
                <PinIcon className="h-4 w-4" />
                {match.location}
              </span>
            )}
            {match.duration && (
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="h-4 w-4" />
                {match.duration}
              </span>
            )}
          </p>
        </div>
        <ScoreRing score={match.score} />
      </header>

      {(match.experience_level || match.source || match.location_match) && (
        <div className="flex flex-wrap gap-2">
          {match.location_match && <span className="pill pill-accent">Preferred location</span>}
          {match.experience_level && <span className="pill">{match.experience_level}</span>}
          {match.source && <span className="pill">{match.source}</span>}
        </div>
      )}

      {match.description && <p className="match-description">{match.description}</p>}

      {match.required_skills.length > 0 && (
        <div>
          <p className="match-section-label">
            Required skills · {match.matched_skills.length}/{match.matched_skills.length + match.missing_skills.length} in your CV
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {[...new Set(match.required_skills)].map((skill) =>
              matched.has(skill) ? (
                <li key={skill} className="skill skill-matched">
                  <CheckIcon className="h-3 w-3" />
                  {skill}
                </li>
              ) : (
                <li key={skill} className="skill skill-missing">
                  {skill}
                </li>
              ),
            )}
          </ul>
        </div>
      )}

      <BreakdownBars breakdown={match.breakdown} />

      <div className="flex justify-end">
        <button type="button" className="button button-small" disabled={busy} onClick={() => onGenerateLetter(match)}>
          <BoltIcon className="h-4 w-4" />
          Generate a cover letter template
        </button>
      </div>
    </article>
  );
}
