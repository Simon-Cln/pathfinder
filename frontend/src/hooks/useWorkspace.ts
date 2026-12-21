'use client';

import { useCallback, useReducer, useRef } from 'react';
import { ApiError, analyzeCv, generateCoverLetter, validateFile } from '@/lib/api';
import type { Analysis, Match, UserSettings } from '@/lib/types';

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
  selectedId: string | null;
  /** Cover letters by offer id: written once, kept while the analysis is open. */
  letters: Record<string, LetterState>;
}

type Action =
  | { type: 'started'; fileName: string }
  | { type: 'succeeded'; analysis: Analysis }
  | { type: 'failed'; message: string }
  | { type: 'selected'; id: string }
  | { type: 'letter'; id: string; letter: LetterState }
  | { type: 'reset' };

const initialState: State = {
  phase: 'home',
  fileName: '',
  analysis: null,
  error: null,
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
      return { ...state, phase: state.analysis ? 'workspace' : 'home', error: action.message };
    case 'selected':
      return { ...state, selectedId: action.id };
    case 'letter':
      return { ...state, letters: { ...state.letters, [action.id]: action.letter } };
    case 'reset':
      return initialState;
  }
}

function describe(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

export function useWorkspace(settings: UserSettings) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const busy = useRef(false);
  const latest = useRef({ settings, state });
  latest.current = { settings, state };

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
      const [analysis] = await Promise.all([analyzeCv(file, latest.current.settings), pause(MIN_PROGRESS_MS)]);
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

  const select = useCallback((id: string) => dispatch({ type: 'selected', id }), []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  return { ...state, analyze, writeLetter, select, reset };
}
