import { ArrowIcon, ArrowLeftIcon, RefreshIcon, SearchIcon, SettingsIcon } from '@/components/icons';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';
import { type FormEvent, useEffect, useState } from 'react';
import { CloseIcon, UserIcon } from '@/components/icons';
import type { ServiceState } from '@/hooks/useService';
import { timeAgo } from '@/lib/format';

interface TopBarProps {
  service: ServiceState;
  /** `home`: page links and the main call to action. `app`: offer status and "New CV". */
  mode: 'home' | 'app';
  /** Home: opens the file picker. App: closes the analysis. */
  onPrimary: () => void;
  /** App: back to the home page (closes the analysis). */
  onHome: () => void;
  /** App: what the user is looking for, in their own words. */
  request: string;
  /** True while the offers are being ranked again for a new request. */
  refining: boolean;
  onRequest: (request: string) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  /** Email of the signed-in person; `null` when signed out; `undefined` when accounts are off. */
  account: string | null | undefined;
  onOpenAccount: () => void;
  onOpenProfile: () => void;
  /** App: whether the request field is shown (it needs an open analysis). */
  showAsk: boolean;
}

function OffersStatus({ service }: { service: ServiceState }) {
  const { health } = service;
  if (health === undefined) return <span className="nav-status">Connexion…</span>;
  if (health === null) {
    return (
      <span className="nav-status nav-status-offline" role="status">
        Service hors ligne
      </span>
    );
  }
  const { offers } = health;
  return (
    <span className="nav-status">
      {offers.live ? 'Offres en direct' : 'Offres de démonstration'}
      {offers.live && (
        <>
          <span className="nav-status-detail">· {timeAgo(offers.updated_at)}</span>
          <button
            type="button"
            className="icon-button"
            aria-label="Actualiser les offres"
            title="Actualiser les offres"
            disabled={service.refreshing}
            onClick={() => void service.refresh()}
          >
            <RefreshIcon className={`h-3.5 w-3.5 ${service.refreshing ? 'animate-spin' : ''}`} />
          </button>
        </>
      )}
    </span>
  );
}

/** "Rather computer vision, or world models": steers the ranking without touching the CV. */
function Ask({ request, refining, onRequest }: Pick<TopBarProps, 'request' | 'refining' | 'onRequest'>) {
  const [draft, setDraft] = useState(request);
  useEffect(() => setDraft(request), [request]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim() !== request) onRequest(draft.trim());
  };
  return (
    <form className={request ? 'ask ask-on' : 'ask'} onSubmit={submit} role="search">
      <SearchIcon className="h-4 w-4 shrink-0" />
      <label className="sr-only" htmlFor="ask-input">
        Que cherchez-vous ?
      </label>
      <input
        id="ask-input"
        type="text"
        maxLength={300}
        placeholder="Que cherchez-vous ? Par exemple : computer vision, world models"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      {refining ? (
        <span className="ask-state" role="status">
          Classement…
        </span>
      ) : draft.trim() !== request ? (
        <button type="submit" className="ask-apply">
          Appliquer
        </button>
      ) : (
        request && (
          <button type="button" className="icon-button icon-button-small" aria-label="Effacer la demande" onClick={() => onRequest('')}>
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        )
      )}
    </form>
  );
}

export default function TopBar({
  service,
  mode,
  onPrimary,
  onHome,
  request,
  refining,
  onRequest,
  onOpenPalette,
  onOpenSettings,
  account,
  onOpenAccount,
  onOpenProfile,
  showAsk,
}: TopBarProps) {
  return (
    <header className="topbar">
      {mode === 'app' ? (
        <div className="flex items-center gap-4">
          <button type="button" className="logo-button" onClick={onHome} aria-label="Retour à l’accueil">
            <Logo />
          </button>
          <button type="button" className="ghost-button" onClick={onHome}>
            <ArrowLeftIcon className="h-4 w-4" />
            Accueil
          </button>
        </div>
      ) : (
        <Logo />
      )}
      {mode === 'app' && showAsk && <Ask request={request} refining={refining} onRequest={onRequest} />}
      <nav className="nav" aria-label="Navigation principale">
        {mode === 'home' ? (
          <>
            <a href="#offers" className="nav-link">
              Offres
            </a>
            <a href="#about" className="nav-link">
              À propos
            </a>
          </>
        ) : (
          <OffersStatus service={service} />
        )}
        <button type="button" className="nav-link nav-link-button" onClick={onOpenProfile}>
          Profil
        </button>
        <button type="button" className="icon-button" onClick={onOpenPalette} aria-label="Ouvrir le menu des commandes" title="Commandes (⌘K)">
          <SearchIcon className="h-4 w-4" />
        </button>
        <button type="button" className="icon-button" aria-label="Réglages" title="Réglages" onClick={onOpenSettings}>
          <SettingsIcon className="h-4 w-4" />
        </button>
        <ThemeToggle />
        {account !== undefined && (
          <button
            type="button"
            className={account ? 'account account-on' : 'account'}
            onClick={onOpenAccount}
            title={account ?? 'Connectez-vous pour garder votre CV et vos candidatures'}
          >
            <UserIcon className="h-4 w-4" />
            <span>{account ? account.split('@')[0] : 'Se connecter'}</span>
          </button>
        )}
        <button type="button" className="nav-cta" onClick={onPrimary}>
          {mode === 'home' ? 'Analyser mon CV' : 'Nouveau CV'}
          <ArrowIcon className="h-4 w-4" />
        </button>
      </nav>
    </header>
  );
}
