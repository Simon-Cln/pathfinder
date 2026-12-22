import { ArrowIcon, RefreshIcon, SearchIcon, SettingsIcon } from '@/components/icons';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';
import type { ServiceState } from '@/hooks/useService';
import { timeAgo } from '@/lib/format';

interface TopBarProps {
  service: ServiceState;
  /** `home`: page links and the main call to action. `app`: offer status and "New CV". */
  mode: 'home' | 'app';
  /** Home: opens the file picker. App: closes the analysis. */
  onPrimary: () => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
}

function OffersStatus({ service }: { service: ServiceState }) {
  const { health } = service;
  if (health === undefined) return <span className="nav-status">Connecting…</span>;
  if (health === null) {
    return (
      <span className="nav-status nav-status-offline" role="status">
        Service offline
      </span>
    );
  }
  const { offers } = health;
  return (
    <span className="nav-status">
      <span className={offers.live ? 'live-mark' : 'live-mark live-mark-off'} />
      <span className="numeric">{offers.count}</span> {offers.live ? 'live offers' : 'demo offers'}
      {offers.live && (
        <>
          <span className="nav-status-detail">· {timeAgo(offers.updated_at)}</span>
          <button
            type="button"
            className="icon-button"
            aria-label="Fetch the offers again"
            title="Fetch the offers again"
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

export default function TopBar({ service, mode, onPrimary, onOpenPalette, onOpenSettings }: TopBarProps) {
  return (
    <header className="topbar">
      <Logo />
      <nav className="nav" aria-label="Main">
        {mode === 'home' ? (
          <>
            <a href="#offers" className="nav-link">
              Offers
            </a>
            <a href="#about" className="nav-link">
              About
            </a>
          </>
        ) : (
          <OffersStatus service={service} />
        )}
        <button type="button" className="icon-button" onClick={onOpenPalette} aria-label="Open the command menu" title="Commands (⌘K)">
          <SearchIcon className="h-4 w-4" />
        </button>
        <button type="button" className="icon-button" aria-label="Settings" title="Settings" onClick={onOpenSettings}>
          <SettingsIcon className="h-4 w-4" />
        </button>
        <ThemeToggle />
        <button type="button" className="nav-cta" onClick={onPrimary}>
          {mode === 'home' ? 'Analyse my CV' : 'New CV'}
          <ArrowIcon className="h-4 w-4" />
        </button>
      </nav>
    </header>
  );
}
