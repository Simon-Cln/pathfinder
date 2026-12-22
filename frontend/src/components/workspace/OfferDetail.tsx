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
  { key: 'match', label: 'Adéquation', hint: '1' },
  { key: 'prepare', label: 'Préparer', hint: '2' },
  { key: 'letter', label: 'Lettre', hint: '3' },
  { key: 'offer', label: 'Offre', hint: '4' },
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
        <p className="detail-lead">Une lettre de motivation pour cette offre, rédigée à partir de votre CV.</p>
        <p className="muted">
          Elle cite les compétences demandées par l’offre que montre votre CV, votre expérience et votre projet les
          plus pertinents, et nomme ce qu’il vous resterait à apprendre. Rien n’est inventé : une partie que votre CV
          ne couvre pas est omise.
        </p>
        <button type="button" className="button" onClick={onWrite}>
          <BoltIcon className="h-4 w-4" />
          Rédiger la lettre
        </button>
      </div>
    );
  }
  if (letter.status === 'loading') {
    return (
      <p className="muted" role="status">
        Rédaction de votre lettre de motivation…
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
          Réessayer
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
    link.download = `lettre-de-motivation-${slugify(match.company || match.title)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="muted">Un modèle construit à partir de votre CV. Relisez-le avant de l’envoyer.</p>
        <div className="flex gap-2">
          <button type="button" className="ghost-button" onClick={copy}>
            {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
            <span aria-live="polite">{copied ? 'Copié' : 'Copier'}</span>
          </button>
          <button type="button" className="ghost-button" onClick={download}>
            <DownloadIcon className="h-4 w-4" />
            Télécharger
          </button>
        </div>
      </div>
      <div className="letter-paper">{text}</div>
    </div>
  );
}

/** The user's own verdict on the offer. It changes nothing on screen: it is what the ranking is measured against. */
function Verdict({ match, tracking }: { match: Match; tracking: Tracking }) {
  const verdict = tracking.judged[match.id];
  const count = Object.keys(tracking.judged).length;
  const choice = (value: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={verdict === value}
      className={verdict === value ? 'segmented-item segmented-item-active' : 'segmented-item'}
      onClick={() => tracking.onJudge(match, verdict === value ? null : value)}
    >
      {label}
    </button>
  );
  return (
    <div className="verdict">
      <span>Candidateriez-vous ?</span>
      <div className="segmented" role="group" aria-label="Cette offre vous correspond-elle ?">
        {choice(true, 'Oui')}
        {choice(false, 'Non')}
      </div>
      {count > 0 && (
        <button
          type="button"
          className="link-button"
          onClick={tracking.onExportJudgments}
          title="Télécharge vos réponses avec le texte de ce CV, pour mesurer le classement avec pathfinder-eval --judged"
        >
          {count} {count > 1 ? 'réponses' : 'réponse'} · exporter
        </button>
      )}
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
        <p className="section-label">Où en est cette candidature</p>
        <div className="segmented" role="group" aria-label="Étape de cette candidature">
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
          {status ? 'Suivie dans la fenêtre Candidatures. Cliquez de nouveau sur l’étape pour arrêter.' : 'Choisissez une étape pour suivre cette candidature.'}
        </p>
      </section>

      <section>
        <p className="section-label">
          À mettre en avant <span className="numeric">{match.matched_skills.length}</span>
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
            <p className="field-hint">L’offre les demande et votre CV les contient : citez-les en premier, avec ses mots.</p>
          </>
        ) : (
          <p className="muted">
            Aucune des compétences citées par l’offre n’est dans votre CV. La correspondance vient de ce que l’offre
            décrit : dites dans la lettre pourquoi le poste s’inscrit dans votre parcours.
          </p>
        )}
      </section>

      {match.evidence.length > 0 && (
        <section>
          <p className="section-label">Déjà dans votre CV</p>
          <ul className="evidence">
            {match.evidence.map((item) => (
              <li key={`${item.skill}-${item.text}`}>
                <span className="tag">{item.skill}</span>
                <q>{item.text}</q>
              </li>
            ))}
          </ul>
          <p className="field-hint">Lignes reprises de votre CV, telles que vous les avez écrites. Remontez-les pour cette candidature.</p>
        </section>
      )}

      {unbacked.length > 0 && (
        <section>
          <p className="section-label">Citées, mais pas démontrées</p>
          <p className="muted">
            {unbacked.join(', ')} : votre CV {unbacked.length === 1 ? 'la cite' : 'les cite'}, mais aucune ligne
            d’expérience ou de projet ne montre où vous {unbacked.length === 1 ? 'l’avez utilisée' : 'les avez utilisées'}.
            Si c’est le cas, ajoutez cette ligne.
          </p>
        </section>
      )}

      {match.implied_skills.length > 0 && (
        <section>
          <p className="section-label">
            Proche de ce que vous faites <span className="numeric">{match.implied_skills.length}</span>
          </p>
          <ul className="evidence">
            {match.implied_skills.map((item) => (
              <li key={item.skill}>
                <span className="tag tag-close">{item.skill}</span>
                <span>votre CV cite {item.source}</span>
              </li>
            ))}
          </ul>
          <p className="field-hint">
            L’offre les demande et votre CV ne les écrit pas, mais il montre quelque chose qui y mène. Si vous les
            connaissez, ajoutez-les à votre CV : elles comptent davantage une fois écrites.
          </p>
        </section>
      )}

      {match.missing_skills.length > 0 && (
        <section>
          <p className="section-label">
            Demandées, absentes de votre CV <span className="numeric">{match.missing_skills.length}</span>
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {match.missing_skills.map((skill) => (
              <li key={skill} className="tag tag-missing">
                {skill}
              </li>
            ))}
          </ul>
          <p className="field-hint">
            Ne les revendiquez pas. Si vous en avez utilisé une, ajoutez-la à votre CV en précisant où ; sinon la
            lettre dit que vous êtes prêt à l’apprendre.
          </p>
        </section>
      )}

      <button type="button" className="button self-start" onClick={onLetter}>
        <BoltIcon className="h-4 w-4" />
        Rédiger la lettre
      </button>
    </>
  );
}

export default function OfferDetail({ match, tab, letter, tracking, onTab, onWriteLetter, onBack }: OfferDetailProps) {
  const status = tracking.applications[match.id]?.status;
  const matched = new Set(match.matched_skills);
  const close = new Map(match.implied_skills.map((item) => [item.skill, item.source]));
  const skills = [...new Set(match.required_skills)];
  const posted = shortDate(match.posted_at);

  return (
    <section className="pane detail-pane" aria-label={`Offre : ${match.title}`}>
      <header className="detail-head">
        <button type="button" className="ghost-button detail-back" onClick={onBack}>
          <ArrowLeftIcon className="h-4 w-4" />
          Toutes les offres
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
              {tracking.fresh.has(match.id) && <span className="tag tag-accent">Nouvelle</span>}
              {status && <span className="tag tag-accent">{STATUSES.find((s) => s.key === status)?.label}</span>}
              {CONTRACT_LABELS[match.contract] && <span className="tag">{CONTRACT_LABELS[match.contract]}</span>}
              {match.remote && <span className="tag">Télétravail</span>}
              {match.location_match && <span className="tag">Votre zone</span>}
              {match.source && <span className="tag">{match.source}</span>}
              {match.experience_level && <span className="tag">{match.experience_level}</span>}
              {posted && <span className="tag">Publiée le {posted}</span>}
            </p>
          </div>
        </div>
        <Verdict match={match} tracking={tracking} />
        <div className="detail-bar">
          <div className="tabs" role="tablist" aria-label="Sections de l’offre">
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
              className="ghost-button detail-open"
              href={match.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Ouvrir l’annonce d’origine"
            >
              Ouvrir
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
                  <ScoreRing score={value} label={`${label} : ${percent(value)} %`} />
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <section>
              <p className="section-label">Pourquoi cette correspondance</p>
              <ul className="space-y-2">
                {match.reasons.map((reason) => (
                  <ReasonItem key={reason.text} reason={reason} />
                ))}
              </ul>
            </section>

            {skills.length > 0 && (
              <section>
                <p className="section-label">
                  {match.skills_inferred ? 'Compétences citées dans l’offre' : 'Compétences demandées'}{' '}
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
                    ) : close.has(skill) ? (
                      <li key={skill} className="tag tag-close" title={`Pas écrit dans votre CV, mais vous citez ${close.get(skill)}`}>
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
              <p className="section-label">Comment le score est construit</p>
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
              <p className="muted">Cette source ne donne pas de description de l’offre.</p>
            )}
            {match.url && (
              <a className="ghost-button" href={match.url} target="_blank" rel="noopener noreferrer">
                Lire l’annonce complète sur {match.source || 'la source'}
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </a>
            )}
          </>
        )}
      </div>
    </section>
  );
}
