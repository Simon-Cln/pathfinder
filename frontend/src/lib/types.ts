// Mirror of the API contract defined in backend/src/pathfinder/schemas.py.

export type Domain = 'Data' | 'Cyber' | 'Software' | 'Other';

export interface DomainPrediction {
  domain: Domain;
  confidence: number;
  scores: Record<Domain, number>;
  models: Record<string, Record<Domain, number>>;
}

export interface Entry {
  title: string;
  details: string[];
}

export interface ChecklistItem {
  key: string;
  label: string;
  done: boolean;
}

export interface Profile {
  name: string;
  education: string;
  skills: string[];
  experiences: Entry[];
  projects: Entry[];
  sections: string[];
  checklist: ChecklistItem[];
  completeness: number;
}

export interface Breakdown {
  /** Keyword overlap (BM25 + TF-IDF). */
  text: number;
  /** Embedding similarity; null when the semantic models are off. */
  semantic: number | null;
  /** Share of the offer's skills found in the CV; null when the offer names none. */
  skills: number | null;
  domain: number;
  /** Cross-encoder relevance; null when the re-ranker did not run. */
  rerank: number | null;
}

export interface Reason {
  tone: 'positive' | 'negative' | 'neutral';
  text: string;
}

export interface Match {
  id: string;
  title: string;
  company: string;
  location: string;
  duration: string;
  description: string;
  required_skills: string[];
  source: string;
  experience_level: string;
  /** Link to the original posting, when the source provides one. */
  url: string;
  /** ISO date (YYYY-MM-DD) or empty. */
  posted_at: string;
  /** Overall relevance between 0 and 1. */
  score: number;
  breakdown: Breakdown;
  matched_skills: string[];
  missing_skills: string[];
  /** True when the offer listed no skills and they were read from its text. */
  skills_inferred: boolean;
  location_match: boolean;
  /** The score put into words: what speaks for the offer and against it. */
  reasons: Reason[];
  /** Direction on the map, in radians: offers with similar content point the same way. */
  angle: number;
  /** Position on the map (about -1.25 to 1.25): offers with similar content are close. */
  x: number;
  y: number;
  /** The offer's own most likely field. */
  offer_domain: Domain;
}

/** Everything needed to recompute a score from a match's breakdown (see lib/scoring.ts). */
export interface RankingWeights {
  text: number;
  semantic: number;
  skills: number;
  domain: number;
  rerank: number;
  location_bonus: number;
  /** Skill coverage credited to an offer that names no skill. */
  assumed_coverage: number;
}

export interface Analysis {
  file_name: string;
  domain: DomainPrediction;
  profile: Profile;
  matches: Match[];
  message: string;
  cv_text: string;
  processing_ms: number;
  /** Offers scored for this CV (0 for a non-technical profile). */
  offers_ranked: number;
  weights: RankingWeights;
  /** Where the candidate stands on the map of offers. */
  origin: { x: number; y: number };
}

export interface UserSettings {
  name: string;
  email: string;
  location: string;
}

export interface OfferSummary {
  id: string;
  title: string;
  company: string;
  location: string;
  source: string;
  url: string;
  posted_at: string;
}
