/** 0.8734 -> 87 */
export function percent(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 100);
}

export type ScoreLevel = 'high' | 'medium' | 'low';

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 0.7) return 'high';
  if (score >= 0.45) return 'medium';
  return 'low';
}

export function slugify(value: string): string {
  return (
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'lettre'
  );
}

/** "just now", "12 min ago", "3 h ago", "2 days ago" for an ISO timestamp; "" if unreadable. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.round((now - then) / 60000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  return `il y a ${days} jour${days === 1 ? '' : 's'}`;
}

/** "20 Dec 2026" for an ISO date; "" if unreadable. */
export function shortDate(iso: string): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "today", "3 d ago", "2 mo ago" for an ISO date; "" if unreadable. */
export function daysAgo(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso);
  if (!iso || Number.isNaN(then)) return '';
  const days = Math.max(0, Math.floor((now - then) / 86_400_000));
  if (days === 0) return 'aujourd’hui';
  if (days < 60) return `il y a ${days} j`;
  return `il y a ${Math.round(days / 30)} mois`;
}

/** Lowercase, accent-free form used to compare what the user types with offer text. */
export function fold(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '')).toUpperCase();
}
