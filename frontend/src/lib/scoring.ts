import type { Match, RankingWeights } from './types';

/**
 * What the user can turn on the mixer, each from 0 to 100.
 * `reading` is how much the second, closer reading of each offer counts against the rest.
 */
export interface Mix {
  meaning: number;
  keywords: number;
  skills: number;
  domain: number;
  reading: number;
  /** What the user asked for in their own words; only counts when they asked. */
  request: number;
}

const SIGNAL_SCALE = 200; // a weight of 0.5 is a fader at 100
const READING_MAX = 0.8; // the second reading never decides alone

export function defaultMix(weights: RankingWeights): Mix {
  return {
    meaning: Math.round(weights.semantic * SIGNAL_SCALE),
    keywords: Math.round(weights.text * SIGNAL_SCALE),
    skills: Math.round(weights.skills * SIGNAL_SCALE),
    domain: Math.round(weights.domain * SIGNAL_SCALE),
    reading: Math.round((weights.rerank / READING_MAX) * 100),
    request: Math.round(weights.request * SIGNAL_SCALE),
  };
}

/**
 * Score of an offer under a mix. Mirrors `InternshipIndex.rank` in the API
 * (backend/src/pathfinder/matching.py); a test there checks that the two agree.
 */
export function scoreWith(match: Match, mix: Mix, weights: RankingWeights): number {
  const { text, semantic, skills, domain, rerank, request } = match.breakdown;
  // Without the embedding model, keywords carry the whole "content" weight.
  const wText = semantic === null ? mix.keywords + mix.meaning : mix.keywords;
  const wSemantic = semantic === null ? 0 : mix.meaning;
  const wRequest = request === null ? 0 : mix.request;
  const total = wText + wSemantic + mix.skills + mix.domain + wRequest;
  if (total === 0) return rerank ?? 0;
  const coverage = skills ?? weights.assumed_coverage;
  let score =
    (wText * text +
      wSemantic * (semantic ?? 0) +
      mix.skills * coverage +
      mix.domain * domain +
      wRequest * (request ?? 0)) /
    total;
  if (match.location_match) score = Math.min(1, score + weights.location_bonus);
  if (rerank !== null) {
    const blend = (mix.reading / 100) * READING_MAX;
    score = (1 - blend) * score + blend * rerank;
  }
  return score;
}

/** The matches re-scored under a mix, best first. */
export function rescore(matches: Match[], mix: Mix, weights: RankingWeights): Match[] {
  return matches
    .map((match) => ({ ...match, score: scoreWith(match, mix, weights) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
