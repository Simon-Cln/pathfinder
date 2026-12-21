'use client';

import { useEffect, useState } from 'react';
import {
  AlertIcon,
  ArrowLeftIcon,
  BoltIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  PinIcon,
} from '@/components/icons';
import { ReasonItem, ScoreRing, SignalBars, subScores } from '@/components/score';
import type { LetterState } from '@/hooks/useWorkspace';
import { percent, shortDate, slugify } from '@/lib/format';
import type { Match } from '@/lib/types';

export type DetailTab = 'match' | 'letter' | 'offer';

const TABS: { key: DetailTab; label: string; hint: string }[] = [
  { key: 'match', label: 'Match', hint: '1' },
  { key: 'letter', label: 'Cover letter', hint: '2' },
  { key: 'offer', label: 'Offer', hint: '3' },
];

interface OfferDetailProps {
  match: Match;
  tab: DetailTab;
  letter: LetterState | undefined;
  onTab: (tab: DetailTab) => void;
  onWriteLetter: (match: Match) => void;
  /** Small screens: go back to the list. */
  onBack: () => void;
}

function Letter({ match, letter, onWrite }: { match: Match; letter: LetterState | undefined; onWrite: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!letter) {
    return (
      <div className="letter-empty">
        <p className="detail-lead">A cover letter for this offer, drafted from your CV.</p>
        <p className="muted">
          It quotes the skills this offer asks for that your CV shows, your most relevant experience and project, and
          names what you would still need to learn. Nothing is invented: a part your CV does not cover is left out.
        </p>
        <button type="button" className="button" onClick={onWrite}>
          <BoltIcon className="h-4 w-4" />
          Write the letter
        </button>
      </div>
    );
  }
  if (letter.status === 'loading') {
    return (
      <p className="muted" role="status">
        Writing your cover letter…
      </p>
    );
  }
  if (letter.status === 'error') {
    return (
      <div className="space-y-3">
        <p className="alert" role="alert">
          <AlertIcon className="h-4 w-4 shrink-0" />
          {letter.message}
        </p>
        <button type="button" className="ghost-button" onClick={onWrite}>
          Try again
        </button>
      </div>
    );
  }

  const text = letter.text;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard unavailable (permissions, insecure context): the text stays selectable.
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `cover-letter-${slugify(match.company || match.title)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="muted">A template in French, built from your CV. Review it before sending.</p>
        <div className="flex gap-2">
          <button type="button" className="ghost-button" onClick={copy}>
            {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
            <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button type="button" className="ghost-button" onClick={download}>
            <DownloadIcon className="h-4 w-4" />
            Download
          </button>
        </div>
      </div>
      <div className="letter-paper">{text}</div>
    </div>
  );
}

export default function OfferDetail({ match, tab, letter, onTab, onWriteLetter, onBack }: OfferDetailProps) {
  const matched = new Set(match.matched_skills);
  const skills = [...new Set(match.required_skills)];
  const posted = shortDate(match.posted_at);

  return (
    <section className="pane detail-pane" aria-label={`Offer: ${match.title}`}>
      <header className="detail-head">
        <button type="button" className="ghost-button detail-back" onClick={onBack}>
          <ArrowLeftIcon className="h-4 w-4" />
          All offers
        </button>
        <div className="flex items-start gap-4">
          <ScoreRing score={match.score} size="large" />
          <div className="min-w-0 flex-1">
            <h2 className="detail-title">{match.title}</h2>
            <p className="detail-meta">
              <span className="detail-company">{match.company}</span>
              {match.location && (
                <span>
                  <PinIcon className="h-3.5 w-3.5" />
                  {match.location}
                </span>
              )}
              {match.duration && (
                <span>
                  <ClockIcon className="h-3.5 w-3.5" />
                  {match.duration}
                </span>
              )}
            </p>
            <p className="detail-tags">
              {match.location_match && <span className="tag tag-accent">Preferred city</span>}
              {match.source && <span className="tag">{match.source}</span>}
              {match.experience_level && <span className="tag">{match.experience_level}</span>}
              {posted && <span className="tag">Posted {posted}</span>}
            </p>
          </div>
        </div>
        <div className="detail-bar">
          <div className="tabs" role="tablist" aria-label="Offer sections">
            {TABS.map(({ key, label, hint }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? 'tab tab-active' : 'tab'}
                onClick={() => onTab(key)}
              >
                {label}
                <kbd>{hint}</kbd>
              </button>
            ))}
          </div>
          {match.url && (
            <a className="ghost-button" href={match.url} target="_blank" rel="noopener noreferrer">
              Open posting
              <ExternalLinkIcon className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </header>

      <div className="detail-body" role="tabpanel">
        {tab === 'match' && (
          <>
            <div className="subscores">
              {subScores(match.breakdown).map(({ label, value }) => (
                <div key={label} className="subscore">
                  <ScoreRing score={value} label={`${label}: ${percent(value)}%`} />
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <section>
              <p className="section-label">Why this match</p>
              <ul className="space-y-2">
                {match.reasons.map((reason) => (
                  <ReasonItem key={reason.text} reason={reason} />
                ))}
              </ul>
            </section>

            {skills.length > 0 && (
              <section>
                <p className="section-label">
                  {match.skills_inferred ? 'Skills mentioned in the offer' : 'Required skills'}{' '}
                  <span className="numeric">
                    {match.matched_skills.length}/{skills.length}
                  </span>
                </p>
                <ul className="flex flex-wrap gap-1.5">
                  {skills.map((skill) =>
                    matched.has(skill) ? (
                      <li key={skill} className="tag tag-have">
                        <CheckIcon className="h-3 w-3" />
                        {skill}
                      </li>
                    ) : (
                      <li key={skill} className="tag tag-missing">
                        {skill}
                      </li>
                    ),
                  )}
                </ul>
              </section>
            )}

            <section>
              <p className="section-label">How the score is built</p>
              <SignalBars breakdown={match.breakdown} />
            </section>
          </>
        )}

        {tab === 'letter' && <Letter match={match} letter={letter} onWrite={() => onWriteLetter(match)} />}

        {tab === 'offer' && (
          <>
            {match.description ? (
              <p className="offer-text">{match.description}</p>
            ) : (
              <p className="muted">This source gives no description for the offer.</p>
            )}
            {match.url && (
              <a className="ghost-button" href={match.url} target="_blank" rel="noopener noreferrer">
                Read the full posting at {match.source || 'the source'}
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </a>
            )}
          </>
        )}
      </div>
    </section>
  );
}
