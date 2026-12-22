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
  /** Job title written under the name, when the CV has one. */
  headline: string;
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
  /** Closeness to what the user asked for in their own words; null without a request. */
  request: number | null;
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
  /** Asked for, not stated in the CV, but one step from a skill it states (counts for half). */
  implied_skills: { skill: string; source: string }[];
  /** True when the offer listed no skills and they were read from its text. */
  skills_inferred: boolean;
  location_match: boolean;
  /** The score put into words: what speaks for the offer and against it. */
  reasons: Reason[];
  /** Position on the map (about -1.25 to 1.25): offers with similar content are close. */
  x: number;
  y: number;
  /** The offer's own most likely field. */
  offer_domain: Domain;
  /** ISO country code, empty when the location does not say. */
  country: string;
  contract:
    | 'internship'
    | 'apprenticeship'
    | 'student_job'
    | 'vie'
    | 'permanent'
    | 'fixed_term'
    | 'thesis'
    | 'freelance'
    | 'other';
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
  /** Weight of the user's own request, when there is one. */
  request: number;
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
  /** What the user asked for, as it was used for this ranking. */
  request: string;
  /** The things the request names, and how many of the offers name each. */
  request_terms: { term: string; offers: number }[];
}

export interface UserSettings {
  name: string;
  email: string;
  location: string;
  /** Only offers in `location` (and around it), instead of a mere preference. */
  strictLocation: boolean;
  /** `FR`, or `any` for no constraint. */
  country: string;
  /** Kinds of contract wanted: internship, apprenticeship, vie, permanent, fixed_term. */
  contracts: string[];
  /** Where the person stands: a key of EXPERIENCE, or '' when they have not said. */
  experience: string;
  /** True once the first-visit questions have been answered. */
  onboarded: boolean;
}

/** What the person corrected on their profile; it wins over what is read from the CV. */
export interface ProfileEdits {
  name: string;
  headline: string;
  education: string;
  addSkills: string[];
  removeSkills: string[];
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
  /** The user's own verdict on offers of this CV: relevant or not. */
  judged: Record<string, boolean>;
  onJudge: (match: Match, relevant: boolean | null) => void;
  /** Downloads the verdicts as a file the evaluation command reads. */
  onExportJudgments: () => void;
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
