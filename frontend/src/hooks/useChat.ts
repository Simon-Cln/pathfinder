'use client';

import { useCallback, useReducer, useRef } from 'react';
import { ApiError, analyzeCv, generateCoverLetter, validateFile } from '@/lib/api';
import type { Analysis, Match, UserSettings } from '@/lib/types';

export type ChatMessage =
  | { id: number; kind: 'bot'; text: string; typed: boolean }
  | { id: number; kind: 'user'; text: string }
  | { id: number; kind: 'upload' }
  | { id: number; kind: 'progress'; label: string }
  | { id: number; kind: 'analysis'; analysis: Analysis }
  | { id: number; kind: 'letter'; title: string; company: string; letter: string; typed: boolean }
  | { id: number; kind: 'error'; text: string };

type Draft = ChatMessage extends infer M ? (M extends ChatMessage ? Omit<M, 'id'> : never) : never;
type Status = 'idle' | 'analyzing' | 'writing';

interface State {
  messages: ChatMessage[];
  nextId: number;
  status: Status;
  analysis: Analysis | null;
}

type Action =
  | { type: 'typed'; id: number }
  | { type: 'analysis_started'; fileName: string }
  | { type: 'analysis_succeeded'; analysis: Analysis }
  | { type: 'analysis_failed'; message: string }
  | { type: 'letter_started'; match: Match }
  | { type: 'letter_succeeded'; match: Match; letter: string }
  | { type: 'letter_failed'; message: string }
  | { type: 'upload_requested' };

const WELCOME =
  "Dear EFREI student, I am PathFinder, an assistant dedicated to helping you land your dream internship based on your skills and aspirations. Let's start by analyzing your CV to find the perfect match for you!";

// A loader that flashes for a few milliseconds reads as a glitch: once shown, it stays this long.
const MIN_PROGRESS_MS = 450;
const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

const initialState: State = {
  messages: [
    { id: 0, kind: 'bot', text: WELCOME, typed: false },
    { id: 1, kind: 'upload' },
  ],
  nextId: 2,
  status: 'idle',
  analysis: null,
};

function append(state: State, drafts: Draft[], keep: (m: ChatMessage) => boolean = () => true): State {
  const added = drafts.map((draft, index) => ({ ...draft, id: state.nextId + index }) as ChatMessage);
  return {
    ...state,
    messages: [...state.messages.filter(keep), ...added],
    nextId: state.nextId + drafts.length,
  };
}

const notTransient = (m: ChatMessage) => m.kind !== 'upload' && m.kind !== 'progress';

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'typed':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === action.id && (m.kind === 'bot' || m.kind === 'letter') ? { ...m, typed: true } : m,
        ),
      };
    case 'analysis_started':
      return {
        ...append(
          state,
          [
            { kind: 'user', text: action.fileName },
            { kind: 'progress', label: 'Reading your CV and ranking the offers' },
          ],
          notTransient,
        ),
        status: 'analyzing',
      };
    case 'analysis_succeeded':
      return {
        ...append(
          state,
          [
            { kind: 'bot', text: action.analysis.message, typed: false },
            { kind: 'analysis', analysis: action.analysis },
          ],
          notTransient,
        ),
        status: 'idle',
        analysis: action.analysis,
      };
    case 'analysis_failed':
      return {
        ...append(state, [{ kind: 'error', text: action.message }, { kind: 'upload' }], notTransient),
        status: 'idle',
      };
    case 'letter_started':
      return {
        ...append(
          state,
          [
            { kind: 'user', text: `Cover letter for “${action.match.title}” at ${action.match.company}` },
            { kind: 'progress', label: 'Writing your cover letter' },
          ],
          notTransient,
        ),
        status: 'writing',
      };
    case 'letter_succeeded':
      return {
        ...append(
          state,
          [
            {
              kind: 'letter',
              title: action.match.title,
              company: action.match.company,
              letter: action.letter,
              typed: false,
            },
          ],
          notTransient,
        ),
        status: 'idle',
      };
    case 'letter_failed':
      return { ...append(state, [{ kind: 'error', text: action.message }], notTransient), status: 'idle' };
    case 'upload_requested':
      return append(state, [{ kind: 'upload' }], notTransient);
  }
}

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

export function useChat(settings: UserSettings) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const busy = useRef(false);
  const latest = useRef({ settings, analysis: state.analysis });
  latest.current = { settings, analysis: state.analysis };

  const analyze = useCallback(async (file: File) => {
    if (busy.current) return;
    const problem = validateFile(file);
    dispatch({ type: 'analysis_started', fileName: file.name });
    if (problem) {
      dispatch({ type: 'analysis_failed', message: problem });
      return;
    }
    busy.current = true;
    try {
      const [analysis] = await Promise.all([analyzeCv(file, latest.current.settings), pause(MIN_PROGRESS_MS)]);
      dispatch({ type: 'analysis_succeeded', analysis });
    } catch (error) {
      dispatch({ type: 'analysis_failed', message: message(error) });
    } finally {
      busy.current = false;
    }
  }, []);

  const requestLetter = useCallback(async (match: Match) => {
    const { analysis, settings: current } = latest.current;
    if (busy.current || !analysis) return;
    busy.current = true;
    dispatch({ type: 'letter_started', match });
    try {
      const letter = await generateCoverLetter(analysis.profile, match, current);
      dispatch({ type: 'letter_succeeded', match, letter });
    } catch (error) {
      dispatch({ type: 'letter_failed', message: message(error) });
    } finally {
      busy.current = false;
    }
  }, []);

  const markTyped = useCallback((id: number) => dispatch({ type: 'typed', id }), []);
  const requestUpload = useCallback(() => dispatch({ type: 'upload_requested' }), []);

  return {
    messages: state.messages,
    status: state.status,
    analysis: state.analysis,
    analyze,
    requestLetter,
    markTyped,
    requestUpload,
  };
}
