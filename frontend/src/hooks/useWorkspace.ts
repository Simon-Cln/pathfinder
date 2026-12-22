'use client';

import { useCallback, useReducer, useRef } from 'react';
import { ApiError, analyzeCv, generateCoverLetter, validateFile } from '@/lib/api';
import type { Analysis, Match, ProfileEdits, UserSettings } from '@/lib/types';

export type LetterState =
  | { status: 'loading' }
  | { status: 'ready'; text: string }
  | { status: 'error'; message: string };

export type Phase = 'home' | 'analyzing' | 'workspace';

interface State {
  phase: Phase;
  fileName: string;
  analysis: Analysis | null;
  error: string | null;
  /** True while the same CV is being ranked again for a new request. */
  refining: boolean;
  selectedId: string | null;
  /** Cover letters by offer id: written once, kept while the analysis is open. */
  letters: Record<string, LetterState>;
}

type Action =
  | { type: 'started'; fileName: string }
  | { type: 'succeeded'; analysis: Analysis }
  | { type: 'failed'; message: string }
  | { type: 'refining' }
  | { type: 'refined'; analysis: Analysis }
  | { type: 'selected'; id: string }
  | { type: 'letter'; id: string; letter: LetterState }
  | { type: 'reset' };

const initialState: State = {
  phase: 'home',
  fileName: '',
  analysis: null,
  error: null,
  refining: false,
  selectedId: null,
  letters: {},
};

// A loader that flashes for a few milliseconds reads as a glitch: once shown, it stays this long.
const MIN_PROGRESS_MS = 450;
const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'started':
      return { ...state, phase: 'analyzing', fileName: action.fileName, error: null };
    case 'succeeded':
      return {
        ...state,
        phase: 'workspace',
        analysis: action.analysis,
        selectedId: action.analysis.matches[0]?.id ?? null,
        letters: {},
      };
    case 'failed':
      // Back to wherever the user was: the previous analysis, if any, is still valid.
      return { ...state, phase: state.analysis ? 'workspace' : 'home', refining: false, error: action.message };
    case 'refining':
      return { ...state, refining: true, error: null };
    case 'refined': {
      // The same CV, ranked again: keep the offer being read if it is still there.
      const kept = action.analysis.matches.some((match) => match.id === state.selectedId);
      return {
        ...state,
        refining: false,
        analysis: action.analysis,
        selectedId: kept ? state.selectedId : (action.analysis.matches[0]?.id ?? null),
      };
    }
    case 'selected':
      return { ...state, selectedId: action.id };
    case 'letter':
      return { ...state, letters: { ...state.letters, [action.id]: action.letter } };
    case 'reset':
      return initialState;
  }
}

function describe(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Une erreur est survenue. Réessayez.';
}

export function useWorkspace(settings: UserSettings, request: string, edits: ProfileEdits) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const busy = useRef(false);
  const latest = useRef({ settings, state, request, edits });
  latest.current = { settings, state, request, edits };
  // The CV stays in memory for as long as its analysis is open, to rank it again on request.
  const kept = useRef<File | null>(null);

  const analyze = useCallback(async (file: File) => {
    if (busy.current) return;
    const problem = validateFile(file);
    if (problem) {
      dispatch({ type: 'failed', message: problem });
      return;
    }
    busy.current = true;
    dispatch({ type: 'started', fileName: file.name });
    try {
      const { settings: current, request: asked, edits: corrections } = latest.current;
      const [analysis] = await Promise.all([
        analyzeCv(file, current, asked, corrections),
        pause(MIN_PROGRESS_MS),
      ]);
      kept.current = file;
      dispatch({ type: 'succeeded', analysis });
    } catch (error) {
      dispatch({ type: 'failed', message: describe(error) });
    } finally {
      busy.current = false;
    }
  }, []);

  const writeLetter = useCallback(async (match: Match) => {
    const { state: current, settings: currentSettings } = latest.current;
    const existing = current.letters[match.id];
    if (!current.analysis || existing?.status === 'loading' || existing?.status === 'ready') return;
    dispatch({ type: 'letter', id: match.id, letter: { status: 'loading' } });
    try {
      const text = await generateCoverLetter(current.analysis.profile, match, currentSettings);
      dispatch({ type: 'letter', id: match.id, letter: { status: 'ready', text } });
    } catch (error) {
      dispatch({ type: 'letter', id: match.id, letter: { status: 'error', message: describe(error) } });
    }
  }, []);

  /** Ranks the open CV again for what the user now asks for, or after they corrected their profile. */
  const refine = useCallback(async (asked: string, next?: { settings: UserSettings; edits: ProfileEdits }) => {
    if (busy.current || !kept.current) return;
    busy.current = true;
    dispatch({ type: 'refining' });
    try {
      // What was just saved may not have reached `latest` yet: it is passed along.
      const { settings: current, edits: corrections } = next ?? latest.current;
      const analysis = await analyzeCv(kept.current, current, asked, corrections);
      dispatch({ type: 'refined', analysis });
    } catch (error) {
      dispatch({ type: 'failed', message: describe(error) });
    } finally {
      busy.current = false;
    }
  }, []);

  const select = useCallback((id: string) => dispatch({ type: 'selected', id }), []);
  const reset = useCallback(() => {
    kept.current = null;
    dispatch({ type: 'reset' });
  }, []);

  return { ...state, analyze, refine, writeLetter, select, reset };
}
