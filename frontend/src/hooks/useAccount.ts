'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { applyState, cloud, localState } from '@/lib/cloud';

const TABLE = 'user_state';
// How often the browser's stores are compared with what was last saved.
const SYNC_EVERY_MS = 4000;

/** What `signUp` returns when the account exists but its email must be confirmed first. */
export const CONFIRM_EMAIL = 'confirm-email';

// The account service answers in English; the usual cases are said in French.
const MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'E-mail ou mot de passe incorrect.',
  'Email not confirmed': 'Votre adresse n’est pas encore confirmée : cliquez le lien reçu par e-mail.',
  'User already registered': 'Un compte existe déjà avec cette adresse : connectez-vous.',
  'Password should be at least 6 characters.': 'Le mot de passe est trop court.',
  'Email rate limit exceeded':
    'Trop d’e-mails de confirmation demandés pour l’instant. Réessayez dans une heure, ou connectez-vous si le compte existe déjà.',
};
const FOLDED = Object.fromEntries(Object.entries(MESSAGES).map(([key, value]) => [key.toLowerCase(), value]));
// The service does not always write a message with the same capitals.
const inFrench = (message: string) => FOLDED[message.toLowerCase().replace(/\.$/, '')] ?? FOLDED[message.toLowerCase()] ?? message;

export interface Account {
  /** False when no account service is configured: the app then never mentions accounts. */
  available: boolean;
  /** False until it is known whether someone is signed in: nothing should be decided before. */
  ready: boolean;
  email: string | null;
  /** Problem with the last save or load, in words. */
  error: string | null;
  /** When the person's data was last loaded from or saved to the server (ISO), if it has been. */
  syncedAt: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** `null` when signed in, `CONFIRM_EMAIL` when the address must be confirmed, else the problem. */
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Deletes everything kept for this person on the server, and signs out. */
  deleteData: () => Promise<string | null>;
}

/**
 * Sign-in and synchronisation. Once signed in, what the app keeps in the browser (CV text,
 * settings, request, applications, answers) is saved to the person's own row, and loaded on
 * another device. Signing out leaves the browser's copy in place.
 */
export function useAccount(): Account {
  const [user, setUser] = useState<{ id: string; email: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [ready, setReady] = useState(cloud === null);
  const saved = useRef<string | null>(null);

  useEffect(() => {
    if (!cloud) return;
    void cloud.auth.getSession().then(({ data }) => {
      const current = data.session?.user;
      setUser(current ? { id: current.id, email: current.email ?? null } : null);
      setReady(true);
    });
    const { data } = cloud.auth.onAuthStateChange((_event, session) => {
      const current = session?.user;
      setUser(current ? { id: current.id, email: current.email ?? null } : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = user?.id ?? null;

  // On sign-in: the server's copy wins when there is one, otherwise this browser's is saved.
  useEffect(() => {
    const service = cloud;
    if (!service || !userId) {
      saved.current = null;
      setSyncedAt(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data, error: failure } = await service.from(TABLE).select('state').eq('user_id', userId).maybeSingle();
      if (cancelled) return;
      if (failure) {
        setError('Vos données enregistrées n’ont pas pu être chargées.');
        return;
      }
      if (data?.state && Object.keys(data.state as object).length > 0) {
        applyState(data.state as Record<string, string>);
      }
      saved.current = JSON.stringify(data?.state ?? {});
      setError(null);
      if (data?.state) setSyncedAt(new Date().toISOString());
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // While signed in: save whenever the browser's stores differ from the last saved copy.
  useEffect(() => {
    const service = cloud;
    if (!service || !userId) return;
    const timer = window.setInterval(() => {
      if (saved.current === null) return; // still loading: never overwrite the server blind
      const state = localState();
      const serialised = JSON.stringify(state);
      if (serialised === saved.current) return;
      saved.current = serialised;
      void service
        .from(TABLE)
        .upsert({ user_id: userId, state, updated_at: new Date().toISOString() })
        .then(({ error: failure }) => {
          setError(failure ? 'Vos modifications n’ont pas pu être enregistrées.' : null);
          if (!failure) setSyncedAt(new Date().toISOString());
        });
    }, SYNC_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!cloud) return 'Aucun service de compte n’est configuré.';
    const { error: failure } = await cloud.auth.signInWithPassword({ email, password });
    return failure ? inFrench(failure.message) : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!cloud) return 'Aucun service de compte n’est configuré.';
    const { data, error: failure } = await cloud.auth.signUp({ email, password });
    if (failure) return inFrench(failure.message);
    return data.session ? null : CONFIRM_EMAIL;
  }, []);

  const signOut = useCallback(async () => {
    await cloud?.auth.signOut();
  }, []);

  const deleteData = useCallback(async () => {
    if (!cloud || !userId) return null;
    const { error: failure } = await cloud.from(TABLE).delete().eq('user_id', userId);
    if (failure) return 'Vos données n’ont pas pu être supprimées. Réessayez.';
    await cloud.auth.signOut();
    return null;
  }, [userId]);

  return { available: cloud !== null, ready, email: user ? (user.email ?? 'Connecté') : null, error, syncedAt, signIn, signUp, signOut, deleteData };
}
