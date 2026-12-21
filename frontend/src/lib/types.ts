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
  text: number;
  skills: number;
  domain: number;
}

export interface Match {
  id: number;
  title: string;
  company: string;
  location: string;
  duration: string;
  description: string;
  required_skills: string[];
  source: string;
  experience_level: string;
  /** Overall relevance between 0 and 1. */
  score: number;
  breakdown: Breakdown;
  matched_skills: string[];
  missing_skills: string[];
  location_match: boolean;
}

export interface Analysis {
  file_name: string;
  domain: DomainPrediction;
  profile: Profile;
  matches: Match[];
  message: string;
  cv_text: string;
  processing_ms: number;
}

export interface UserSettings {
  name: string;
  email: string;
  location: string;
}

export type Tab = 'dashboard' | 'matches' | 'profile';
