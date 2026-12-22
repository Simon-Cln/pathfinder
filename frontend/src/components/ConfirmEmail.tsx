import { AlertIcon, ArrowIcon } from '@/components/icons';

interface ConfirmEmailProps {
  email: string;
  busy: boolean;
  /** Problem with the last attempt to sign in, in words. */
  problem: string | null;
  onSignIn: () => void;
  onBack: () => void;
}

/** After an account is created: what to do next, said as good news and not as an error. */
export default function ConfirmEmail({ email, busy, problem, onSignIn, onBack }: ConfirmEmailProps) {
  return (
    <div className="confirm" role="status">
      <p className="confirm-title">Compte créé. Vérifiez votre boîte mail.</p>
      <p className="muted">
        Un lien de confirmation vient d’être envoyé à <strong>{email}</strong>. Cliquez-le, puis revenez ici.
      </p>
      {problem && (
        <p className="alert" role="alert">
          <AlertIcon className="h-4 w-4 shrink-0" />
          {problem}
        </p>
      )}
      <div className="gate-actions">
        <button type="button" className="button" disabled={busy} onClick={onSignIn}>
          J’ai confirmé, me connecter
          <ArrowIcon className="h-4 w-4" />
        </button>
        <button type="button" className="link-button" onClick={onBack}>
          Changer d’adresse
        </button>
      </div>
      <p className="field-hint">
        Rien reçu ? Regardez dans les indésirables. Si le lien affiche une page d’erreur après le clic, votre adresse
        est tout de même confirmée.
      </p>
    </div>
  );
}
