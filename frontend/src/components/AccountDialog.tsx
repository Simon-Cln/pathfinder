'use client';

import { type FormEvent, useState } from 'react';
import Dialog from '@/components/Dialog';
import { AlertIcon, CloseIcon } from '@/components/icons';
import ConfirmEmail from '@/components/ConfirmEmail';
import { type Account, CONFIRM_EMAIL } from '@/hooks/useAccount';
import { timeAgo } from '@/lib/format';

interface AccountDialogProps {
  account: Account;
  onClose: () => void;
}

/** Sign in or create an account; once signed in, what is kept and how to delete it. */
export default function AccountDialog({ account, onClose }: AccountDialogProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // True once an account has been created and its address awaits confirmation.
  const [sent, setSent] = useState(false);

  const run = async (action: () => Promise<string | null>, close: boolean) => {
    setBusy(true);
    const problem = await action();
    setBusy(false);
    if (problem === CONFIRM_EMAIL) {
      setSent(true);
      setMessage(null);
      return;
    }
    setMessage(problem);
    if (!problem && close) onClose();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => account.signIn(email.trim(), password), true);
  };

  return (
    <Dialog label="Compte" onClose={onClose}>
      <header className="dialog-header">
        <h2>{account.email ? 'Votre compte' : 'Se connecter'}</h2>
        <button type="button" className="icon-button" aria-label="Fermer" onClick={onClose}>
          <CloseIcon className="h-4 w-4" />
        </button>
      </header>
      {account.email ? (
        <div className="dialog-body">
          <div className="space-y-2">
            <p className="section-label">Connecté en tant que</p>
            <p className="detail-lead">{account.email}</p>
            <p className="sync-state" role="status">
              {account.syncedAt ? `Enregistré sur le serveur ${timeAgo(account.syncedAt)}` : 'Enregistrement en cours…'}
            </p>
            <p className="field-hint">
              Gardé pour vous sur le serveur, et chargé sur tout appareil où vous vous connectez : le texte de votre
              CV, ce que vous cherchez, vos candidatures et vos réponses à « Candidateriez-vous ? ». Vous seul pouvez
              les lire.
            </p>
          </div>
          {(message || account.error) && (
            <p className="alert" role="alert">
              <AlertIcon className="h-4 w-4 shrink-0" />
              {message ?? account.error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="ghost-button" disabled={busy} onClick={() => void run(async () => (await account.signOut(), null), true)}>
              Se déconnecter
            </button>
            {confirming ? (
              <button type="button" className="ghost-button tag-danger" disabled={busy} onClick={() => void run(account.deleteData, true)}>
                Oui, supprimer tout ce qui est gardé pour moi
              </button>
            ) : (
              <button type="button" className="ghost-button" onClick={() => setConfirming(true)}>
                Supprimer mes données…
              </button>
            )}
          </div>
          {confirming && (
            <p className="field-hint">
              Votre CV, vos candidatures et vos réponses sont supprimés du serveur, et vous êtes déconnecté. La copie
              de ce navigateur reste tant que vous ne l’effacez pas. C’est irréversible.
            </p>
          )}
        </div>
      ) : sent ? (
        <div className="dialog-body">
          <ConfirmEmail
            email={email.trim()}
            busy={busy}
            problem={message}
            onSignIn={() => void run(() => account.signIn(email.trim(), password), true)}
            onBack={() => {
              setSent(false);
              setMessage(null);
            }}
          />
        </div>
      ) : (
        <>
          <div className="dialog-body">
            <form id="account-form" className="space-y-4" onSubmit={submit}>
              <p className="muted">
                Un compte garde votre CV, votre recherche et vos candidatures, et vous les rend sur vos autres
                appareils. Sans compte, tout reste dans ce navigateur.
              </p>
              <div>
                <label className="field-label" htmlFor="account-email">
                  E-mail
                </label>
                <input id="account-email" data-autofocus type="email" required className="input" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
              <div>
                <label className="field-label" htmlFor="account-password">
                  Mot de passe
                </label>
                <input id="account-password" type="password" required minLength={8} className="input" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
                <p className="field-hint">Huit caractères ou plus.</p>
              </div>
            </form>
            {message && (
              <p className="alert" role="alert">
                <AlertIcon className="h-4 w-4 shrink-0" />
                {message}
              </p>
            )}
          </div>
          <footer className="dialog-footer">
            <button
              type="button"
              className="ghost-button"
              disabled={busy || !email.trim() || password.length < 8}
              onClick={() => void run(() => account.signUp(email.trim(), password), true)}
            >
              Créer un compte
            </button>
            <button type="submit" form="account-form" className="button" disabled={busy}>
              Se connecter
            </button>
          </footer>
        </>
      )}
    </Dialog>
  );
}
