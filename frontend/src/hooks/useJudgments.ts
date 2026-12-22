'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { Analysis, Match } from '@/lib/types';

const KEY = 'pathfinder:judgments';

/** What is kept of an offer with its judgement: enough to rank it again later, off-line. */
type OfferSnapshot = Pick<
  Match,
  | 'id'
  | 'title'
  | 'company'
  | 'location'
  | 'description'
  | 'required_skills'
  | 'source'
  | 'posted_at'
  | 'url'
  | 'country'
  | 'contract'
>;

interface JudgedCv {
  name: string;
  text: string;
  judgments: Record<string, { offer: OfferSnapshot; relevant: boolean }>;
}

type Store = Record<string, JudgedCv>;

const NONE: Store = {};
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedValue: Store = NONE;

function read(): Store {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return cachedValue;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedValue = raw ? (JSON.parse(raw) as Store) : NONE;
    } catch {
      cachedValue = NONE;
    }
  }
  return cachedValue;
}

function write(next: Store): void {
  cachedValue = next;
  cachedRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(KEY, cachedRaw);
  } catch {
    // storage disabled or full: the judgements last for this page only
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** A short, stable key for a CV: the same text gives the same key at the next visit. */
function fingerprint(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `${text.length}-${(hash >>> 0).toString(36)}`;
}

function snapshot(match: Match): OfferSnapshot {
  const { id, title, company, location, description, required_skills, source, posted_at, url, country, contract } =
    match;
  return { id, title, company, location, description, required_skills, source, posted_at, url, country, contract };
}

/**
 * "Relevant / not relevant" marks on offers, per CV. They are the only human-made measure of
 * the ranking: exported as a file, they feed `pathfinder-eval --judged`.
 * Kept in this browser with the text of the CV they are about; nothing is sent to the server.
 */
export function useJudgments(analysis: Analysis | null) {
  const store = useSyncExternalStore(subscribe, read, () => NONE);
  const key = useMemo(() => (analysis ? fingerprint(analysis.cv_text) : null), [analysis]);
  const current = key ? store[key] : undefined;

  const judged = useMemo(() => {
    const marks: Record<string, boolean> = {};
    for (const [id, item] of Object.entries(current?.judgments ?? {})) marks[id] = item.relevant;
    return marks;
  }, [current]);

  const judge = useCallback(
    (match: Match, relevant: boolean | null) => {
      if (!analysis || !key) return;
      const all = { ...read() };
      const cv = all[key] ?? { name: analysis.file_name, text: analysis.cv_text, judgments: {} };
      const judgments = { ...cv.judgments };
      if (relevant === null) delete judgments[match.id];
      else judgments[match.id] = { offer: snapshot(match), relevant };
      if (Object.keys(judgments).length) all[key] = { ...cv, judgments };
      else delete all[key];
      write(all);
    },
    [analysis, key],
  );

  /** Downloads the judgements of this CV, with its text, as a file for `pathfinder-eval --judged`. */
  const exportFile = useCallback(() => {
    if (!current) return;
    const payload = {
      version: 1,
      exported_at: new Date().toISOString(),
      cv: { name: current.name, text: current.text },
      judgments: Object.values(current.judgments),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `judged-${current.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'cv'}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [current]);

  return { judged, judge, exportFile };
}
