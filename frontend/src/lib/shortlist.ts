import type { ApplicationStatus, Match, Shortlist } from './types';

/**
 * Offers worth an application: the best ones above the threshold, a handful at most.
 * `matches` must be sorted best first. Scores change with the mixer, so this is computed here.
 */
export function shortlisted(matches: Match[], shortlist: Shortlist): Set<string> {
  return new Set(
    matches
      .filter((match) => match.score >= shortlist.threshold)
      .slice(0, shortlist.size)
      .map((match) => match.id),
  );
}

export const STATUSES: { key: ApplicationStatus; label: string }[] = [
  { key: 'to_send', label: 'To send' },
  { key: 'sent', label: 'Sent' },
  { key: 'follow_up', label: 'Follow up' },
  { key: 'interview', label: 'Interview' },
  { key: 'closed', label: 'Closed' },
];

export const CONTRACT_LABELS: Record<string, string> = {
  internship: 'Internship',
  apprenticeship: 'Apprenticeship',
  student_job: 'Student job',
};

const REASONS: Record<string, string> = {
  contract: 'not the contract you want',
  country: 'outside your country',
  place: 'outside your area',
  language: 'in another language',
  age: 'posted too long ago',
};

/** "48 outside your country, 10 not the contract you want": why offers were left out. */
export function describeExcluded(excluded: Record<string, number>): string {
  return Object.entries(excluded)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([reason, count]) => `${count} ${REASONS[reason] ?? reason}`)
    .join(', ');
}
