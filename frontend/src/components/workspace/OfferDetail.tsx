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
import { CONTRACT_LABELS, STATUSES } from '@/lib/shortlist';
import type { Match, Tracking } from '@/lib/types';

export type DetailTab = 'match' | 'prepare' | 'letter' | 'offer';

const TABS: { key: DetailTab; label: string; hint: string }[] = [
  { key: 'match', label: 'Match', hint: '1' },
  { key: 'prepare', label: 'Prepare', hint: '2' },
  { key: 'letter', label: 'Letter', hint: '3' },
  { key: 'offer', label: 'Offer', hint: '4' },
];

interface OfferDetailProps {
  match: Match;
  tab: DetailTab;
  letter: LetterState | undefined;
  tracking: Tracking;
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

/** What to do to this offer before applying: what to show, what backs it, what is missing. */
function Prepare({ match, tracking, onLetter }: { match: Match; tracking: Tracking; onLetter: () => void }) {
  const status = tracking.applications[match.id]?.status ?? null;
  const backed = new Set(match.evidence.map((item) => item.skill));
  const unbacked = match.matched_skills.filter((skill) => !backed.has(skill));
  return (
    <>
      <section>
        <p className="section-label">Where this application stands</p>
        <div className="segmented" role="group" aria-label="Stage of this application">
          {STATUSES.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={status === key}
              className={status === key ? 'segmented-item segmented-item-active' : 'segmented-item'}
              onClick={() => tracking.onStatus(match, status === key ? null : key)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="field-hint">
          {status ? 'Followed in the Applications window. Click the stage again to stop.' : 'Pick a stage to follow this application.'}
        </p>
      </section>

      <section>
        <p className="section-label">
          Put forward <span className="numeric">{match.matched_skills.length}</span>
        </p>
        {match.matched_skills.length > 0 ? (
          <>
            <ul className="flex flex-wrap gap-1.5">
              {match.matched_skills.map((skill) => (
                <li key={skill} className="tag tag-have">
                  <CheckIcon className="h-3 w-3" />
                  {skill}
                </li>
              ))}
            </ul>
            <p className="field-hint">The offer asks for these and your CV has them: name them first, in its words.</p>
          </>
        ) : (
          <p className="muted">
            None of the skills this offer names is in your CV. The match comes from what the offer describes: say in
            the letter why the role fits your path.
          </p>
        )}
      </section>

      {match.evidence.length > 0 && (
        <section>
          <p className="section-label">Already in your CV</p>
          <ul className="evidence">
            {match.evidence.map((item) => (
              <li key={`${item.skill}-${item.text}`}>
                <span className="tag">{item.skill}</span>
                <q>{item.text}</q>
              </li>
            ))}
          </ul>
          <p className="field-hint">Lines quoted from your CV as you wrote them. Move them up for this application.</p>
        </section>
      )}

      {unbacked.length > 0 && (
        <section>
          <p className="section-label">Listed, but not shown</p>
          <p className="muted">
            {unbacked.join(', ')}: your CV lists {unbacked.length === 1 ? 'it' : 'them'}, but no experience or project
            line shows where you used {unbacked.length === 1 ? 'it' : 'them'}. If you did, add that line.
          </p>
        </section>
      )}

      {match.missing_skills.length > 0 && (
        <section>
          <p className="section-label">
            Asked for, not in your CV <span className="numeric">{match.missing_skills.length}</span>
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {match.missing_skills.map((skill) => (
              <li key={skill} className="tag tag-missing">
                {skill}
              </li>
            ))}
          </ul>
          <p className="field-hint">
            Do not claim them. If you have used one, add it to your CV with where; otherwise the letter says you are
            ready to learn it.
          </p>
        </section>
      )}

      <button type="button" className="button self-start" onClick={onLetter}>
        <BoltIcon className="h-4 w-4" />
        Write the letter
      </button>
    </>
  );
}

export default function OfferDetail({ match, tab, letter, tracking, onTab, onWriteLetter, onBack }: OfferDetailProps) {
  const status = tracking.applications[match.id]?.status;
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
              {tracking.fresh.has(match.id) && <span className="tag tag-accent">New</span>}
              {status && <span className="tag tag-accent">{STATUSES.find((s) => s.key === status)?.label}</span>}
              {CONTRACT_LABELS[match.contract] && <span className="tag">{CONTRACT_LABELS[match.contract]}</span>}
              {match.remote && <span className="tag">Remote</span>}
              {match.location_match && <span className="tag">Your area</span>}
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
            <a
              className="ghost-button"
              href={match.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open the original posting"
            >
              Open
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

        {tab === 'prepare' && (
          <Prepare
            match={match}
            tracking={tracking}
            onLetter={() => {
              onTab('letter');
              onWriteLetter(match);
            }}
          />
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
