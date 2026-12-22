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
  /** ISO country code, empty when the location does not say. */
  country: string;
  contract: 'internship' | 'apprenticeship' | 'student_job' | 'other';
  remote: boolean;
  /** Language the offer is written in. */
  language: string;
  /** Lines of the CV, quoted as written, that show a skill the offer asks for. */
  evidence: { skill: string; text: string }[];
}

/** Offers scoring at least `threshold`, and at most `size` of them, are worth applying to. */
export interface Shortlist {
  threshold: number;
  size: number;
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
  /** Offers that passed the filters and were scored (0 for a non-technical profile). */
  offers_ranked: number;
  weights: RankingWeights;
  /** Where the candidate stands on the map of offers. */
  origin: { x: number; y: number };
  /** Offers in the catalogue, before filtering. */
  offers_total: number;
  /** Offers left out, by the first constraint they fail: contract, country, place, language, age. */
  excluded: Record<string, number>;
  shortlist: Shortlist;
}

export interface UserSettings {
  name: string;
  email: string;
  location: string;
  /** Only offers in `location` (and around it), instead of a mere preference. */
  strictLocation: boolean;
  /** `FR`, or `any` for no constraint. */
  country: string;
  internships: boolean;
  apprenticeships: boolean;
}

export type ApplicationStatus = 'to_send' | 'sent' | 'follow_up' | 'interview' | 'closed';

/** An application the user follows; kept in the browser, with enough of the offer to outlive it. */
export interface Application {
  id: string;
  title: string;
  company: string;
  url: string;
  status: ApplicationStatus;
  updated_at: string;
}

/** What the lists and the offer panel need to know beyond the offers themselves. */
export interface Tracking {
  /** Offers worth an application under the current mix. */
  shortlisted: Set<string>;
  /** Offers that were not there at the previous analysis. */
  fresh: Set<string>;
  applications: Record<string, Application>;
  onStatus: (offer: Pick<Match, 'id' | 'title' | 'company' | 'url'>, status: ApplicationStatus | null) => void;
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
