import { BoltIcon, CheckIcon, ClockIcon, ExternalLinkIcon, PinIcon } from '@/components/icons';
import { percent, scoreLevel, shortDate } from '@/lib/format';
import type { Breakdown, Match } from '@/lib/types';

const SIGNALS: { key: keyof Breakdown; label: string; hint: string }[] = [
  { key: 'text', label: 'Keywords', hint: 'Words your CV shares with the offer' },
  { key: 'semantic', label: 'Meaning', hint: 'How close your profile and the offer are in meaning, whatever the wording or language' },
  { key: 'skills', label: 'Skills', hint: 'Share of the offer’s skills found in your CV' },
  { key: 'domain', label: 'Domain', hint: 'How well the offer fits your field' },
  { key: 'rerank', label: 'Relevance', hint: 'A second model read your profile and this offer together' },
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
  // A signal the pipeline could not compute (model off, offer without skills) is left out.
  const signals = SIGNALS.flatMap((signal) => {
    const value = breakdown[signal.key];
    return value === null || value === undefined ? [] : [{ ...signal, value }];
  });
  return (
    <dl className="breakdown" style={{ gridTemplateColumns: `repeat(${signals.length}, minmax(0, 1fr))` }}>
      {signals.map(({ key, label, hint, value }) => (
        <div key={key} title={hint}>
          <div className="flex items-center justify-between gap-2 text-xs">
            <dt className="truncate text-[--text-secondary]">{label}</dt>
            <dd className="text-[--text-primary]">{percent(value)}%</dd>
          </div>
          <div className="breakdown-track">
            <div className="breakdown-value" style={{ width: `${percent(value)}%` }} />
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

      <div className="flex flex-wrap gap-2">
        {match.location_match && <span className="pill pill-accent">Preferred location</span>}
        {match.experience_level && <span className="pill">{match.experience_level}</span>}
        {match.source && <span className="pill">{match.source}</span>}
        {shortDate(match.posted_at) && <span className="pill">Posted {shortDate(match.posted_at)}</span>}
      </div>

      {match.description && <p className="match-description">{match.description}</p>}

      {match.required_skills.length > 0 && (
        <div>
          <p className="match-section-label">
            {match.skills_inferred ? 'Skills mentioned in the offer' : 'Required skills'} · {match.matched_skills.length}/{match.matched_skills.length + match.missing_skills.length} in your CV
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

      <div className="flex flex-wrap items-center justify-end gap-2">
        {match.url && (
          <a className="upload-button" href={match.url} target="_blank" rel="noopener noreferrer">
            View offer
            <ExternalLinkIcon className="h-3.5 w-3.5" />
          </a>
        )}
        <button type="button" className="button button-small" disabled={busy} onClick={() => onGenerateLetter(match)}>
          <BoltIcon className="h-4 w-4" />
          Generate a cover letter template
        </button>
      </div>
    </article>
  );
}
