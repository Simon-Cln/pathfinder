import { EXPERIENCE } from './shortlist';
import type { Analysis, Match, OfferSummary, Profile, ProfileEdits, UserSettings } from './types';

const BASE = '/api/backend';
/** How many offers the interface asks for: all of them carry every signal, so it can re-weight them. */
export const RANKED_OFFERS = 100;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt'];

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new ApiError('Le service d’analyse est injoignable. Vérifiez que le backend est lancé.');
  }
  if (!response.ok) {
    throw new ApiError(await errorMessage(response), response.status);
  }
  return response.json() as Promise<T>;
}

async function errorMessage(response: Response): Promise<string> {
  if (response.status >= 500) {
    return 'Le service d’analyse est indisponible. Vérifiez que le backend est lancé.';
  }
  try {
    const body = await response.json();
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail) && body.detail[0]?.msg) return body.detail[0].msg;
  } catch {
    // not JSON: fall through to the generic message
  }
  return `La requête a échoué (HTTP ${response.status}).`;
}

/** Client-side check, so obvious mistakes never reach the server. */
export function validateFile(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some((extension) => name.endsWith(extension))) {
    return 'Format non pris en charge : envoyez un fichier PDF, DOCX ou TXT.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Ce fichier dépasse 5 Mo.';
  }
  return null;
}

export function analyzeCv(
  file: File,
  settings: UserSettings,
  asked = '',
  edits: ProfileEdits | null = null,
): Promise<Analysis> {
  const form = new FormData();
  form.append('file', file);
  form.append('top_k', String(RANKED_OFFERS));
  if (settings.location.trim()) {
    form.append('location', settings.location.trim());
    form.append('strict_location', String(settings.strictLocation));
  }
  form.append('country', settings.country);
  if (asked.trim()) form.append('request', asked.trim().slice(0, 300));
  // With no contract chosen there would be nothing to show: the default pair is then asked for.
  form.append('contracts', (settings.contracts.length ? settings.contracts : ['internship', 'apprenticeship']).join(','));
  const years = EXPERIENCE.find((level) => level.key === settings.experience)?.years;
  if (typeof years === 'number') form.append('experience_years', String(years));
  if (edits) {
    form.append(
      'profile',
      JSON.stringify({
        name: edits.name,
        headline: edits.headline,
        education: edits.education,
        add_skills: edits.addSkills,
        remove_skills: edits.removeSkills,
      }),
    );
  }
  return request<Analysis>('/api/v1/analyze', { method: 'POST', body: form });
}

export async function generateCoverLetter(
  profile: Profile,
  match: Match,
  settings: UserSettings,
): Promise<string> {
  const { letter } = await request<{ letter: string }>('/api/v1/cover-letter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      profile,
      title: match.title,
      company: match.company,
      location: match.location,
      matched_skills: match.matched_skills,
      missing_skills: match.missing_skills,
      name: settings.name,
      email: settings.email,
    }),
  });
  return letter;
}

export interface OffersStatus {
  count: number;
  /** False when the bundled demo catalogue is served. */
  live: boolean;
  updated_at: string;
  sources: Record<string, number>;
  errors: Record<string, string>;
}

export interface ServiceHealth {
  status: string;
  internships: number;
  transformer_loaded: boolean;
  semantic_loaded: boolean;
  reranker_loaded: boolean;
  offers: OffersStatus;
}

export interface SampleCv {
  id: string;
  label: string;
  text: string;
}

/** `null` when the API cannot be reached. */
export async function getHealth(): Promise<ServiceHealth | null> {
  try {
    return await request<ServiceHealth>('/health', { method: 'GET' });
  } catch {
    return null;
  }
}

export async function getSamples(): Promise<SampleCv[]> {
  try {
    return await request<SampleCv[]>('/api/v1/samples', { method: 'GET' });
  } catch {
    return [];
  }
}

/** Asks the API to fetch its live sources again. Throws ApiError (429 when asked too often). */
export function refreshOffers(): Promise<OffersStatus> {
  return request<OffersStatus>('/api/v1/offers/refresh', { method: 'POST' });
}

export async function getRecentOffers(limit = 14): Promise<OfferSummary[]> {
  try {
    return await request<OfferSummary[]>(`/api/v1/offers/recent?limit=${limit}`, { method: 'GET' });
  } catch {
    return [];
  }
}
