import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * The account service, when one is configured. Without it the app works exactly as before:
 * everything stays in the browser and nothing asks to sign in.
 */
export const cloud: SupabaseClient | null = url && key ? createClient(url, key) : null;

/** What follows a person from one device to another: the browser stores of the app. */
export const SYNCED_KEYS = [
  'pathfinder:cv',
  'pathfinder:settings',
  'pathfinder:profile',
  'pathfinder:request',
  'pathfinder:applications',
  'pathfinder:judgments',
] as const;

export type CloudState = Partial<Record<(typeof SYNCED_KEYS)[number], string>>;

/** The synced stores as they are in this browser. */
export function localState(): CloudState {
  const state: CloudState = {};
  for (const name of SYNCED_KEYS) {
    try {
      const value = window.localStorage.getItem(name);
      if (value !== null) state[name] = value;
    } catch {
      // storage disabled: nothing to sync
    }
  }
  return state;
}

/** Replaces the synced stores of this browser, and tells the app they changed. */
export function applyState(state: CloudState): void {
  for (const name of SYNCED_KEYS) {
    try {
      const value = state[name];
      if (typeof value === 'string') window.localStorage.setItem(name, value);
      else window.localStorage.removeItem(name);
    } catch {
      // storage disabled
    }
  }
  window.dispatchEvent(new Event('storage'));
}
