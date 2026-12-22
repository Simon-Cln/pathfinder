import type { ApplicationStatus, Match, Shortlist } from './types';

/**
 * Offers worth an application: the best ones above the threshold, in the candidate's own field,
 * a handful at most.
 * `matches` must be sorted best first. Scores change with the mixer, so this is computed here.
 */
export function shortlisted(matches: Match[], shortlist: Shortlist, field: string): Set<string> {
  return new Set(
    matches
      // An offer from another field is never "worth applying to", however many skills it shares.
      .filter((match) => match.score >= shortlist.threshold && match.offer_domain === field)
      .slice(0, shortlist.size)
      .map((match) => match.id),
  );
}

/**
 * Offers worth showing at all: those of the candidate's own field, and those that name what
 * the candidate asked for. A security offer is not a "lower match" for someone in AI: it is
 * not for them.
 */
export function relevant(matches: Match[], field: string): Match[] {
  return matches.filter(
    (match) => match.offer_domain === field || (match.breakdown.request !== null && match.breakdown.request >= 0.75),
  );
}

export const STATUSES: { key: ApplicationStatus; label: string }[] = [
  { key: 'to_send', label: 'À envoyer' },
  { key: 'sent', label: 'Envoyée' },
  { key: 'follow_up', label: 'À relancer' },
  { key: 'interview', label: 'Entretien' },
  { key: 'closed', label: 'Close' },
];

/** Kinds of contract a person can ask for, in the order they are offered. */
export const CONTRACTS: { key: string; label: string; note: string }[] = [
  { key: 'internship', label: 'Stage', note: 'Quelques mois pour découvrir un métier' },
  { key: 'apprenticeship', label: 'Alternance', note: 'Étudier et travailler en même temps' },
  { key: 'vie', label: 'VIE', note: 'Une mission à l’étranger' },
  { key: 'permanent', label: 'CDI', note: 'Un premier poste, pour durer' },
  { key: 'fixed_term', label: 'CDD', note: 'Une mission à durée fixée' },
  { key: 'thesis', label: 'Thèse CIFRE', note: 'La recherche, en entreprise' },
  { key: 'freelance', label: 'Freelance', note: 'À votre compte, mission par mission' },
  { key: 'student_job', label: 'Job étudiant', note: 'À côté des études' },
];

/**
 * Where a person stands. `years` is the experience offers may ask of them (an offer asking for
 * a year more is still shown); `null` means no limit.
 */
export const EXPERIENCE: { key: string; label: string; note: string; years: number | null }[] = [
  { key: 'student', label: 'Étudiant', note: 'Encore en formation', years: 0 },
  { key: 'graduate', label: 'Jeune diplômé', note: 'Tout juste sorti d’école', years: 0 },
  { key: '1-3', label: '1 à 3 ans', note: 'Une première expérience', years: 3 },
  { key: '3-5', label: '3 à 5 ans', note: 'Un métier bien en main', years: 5 },
  { key: '5+', label: 'Plus de 5 ans', note: 'Confirmé', years: null },
];

export const CONTRACT_LABELS: Record<string, string> = {
  ...Object.fromEntries(CONTRACTS.map(({ key, label }) => [key, label])),
};

const REASONS: Record<string, string> = {
  contract: 'd’un autre type de contrat',
  seniority: 'demandant plus d’expérience que la vôtre',
  country: 'hors de votre pays',
  place: 'hors de votre zone',
  language: 'dans une autre langue',
  age: 'datant de trop longtemps',
};

/** "48 outside your country, 10 not the contract you want": why offers were left out. */
export function describeExcluded(excluded: Record<string, number>): string {
  return Object.entries(excluded)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([reason, count]) => `${count} ${REASONS[reason] ?? reason}`)
    .join(', ');
}
