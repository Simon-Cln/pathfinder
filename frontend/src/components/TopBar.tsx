import { PlusIcon, RefreshIcon, SearchIcon, SettingsIcon, SparkIcon } from '@/components/icons';
import ThemeToggle from '@/components/ThemeToggle';
import type { ServiceState } from '@/hooks/useService';
import { timeAgo } from '@/lib/format';

interface TopBarProps {
  service: ServiceState;
  /** Shown once an analysis is open. */
  onNewAnalysis?: () => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
}

function OffersStatus({ service }: { service: ServiceState }) {
  const { health } = service;
  if (health === undefined) {
    return (
      <span className="status">
        <span className="status-dot" />
        Connecting…
      </span>
    );
  }
  if (health === null) {
    return (
      <span className="status status-offline" role="status">
        <span className="status-dot" />
        Analysis service offline
      </span>
    );
  }
  const { offers } = health;
  return (
    <span className="status status-online">
      <span className="status-dot" />
      <span className="numeric">{offers.count}</span>
      {offers.live ? (
        <>
          <span>live offers</span>
          <span className="status-detail">· updated {timeAgo(offers.updated_at)}</span>
          <button
            type="button"
            className="icon-button icon-button-small"
            aria-label="Fetch the offers again"
            title="Fetch the offers again"
            disabled={service.refreshing}
            onClick={() => void service.refresh()}
          >
            <RefreshIcon className={`h-3.5 w-3.5 ${service.refreshing ? 'animate-spin' : ''}`} />
          </button>
        </>
      ) : (
        <span>
          offers <span className="status-detail">· demo catalogue, not live</span>
        </span>
      )}
    </span>
  );
}

export default function TopBar({ service, onNewAnalysis, onOpenPalette, onOpenSettings }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">
          <SparkIcon className="h-3.5 w-3.5" />
        </span>
        PathFinder
      </div>
      <OffersStatus service={service} />
      <div className="topbar-actions">
        {onNewAnalysis && (
          <button type="button" className="ghost-button" onClick={onNewAnalysis}>
            <PlusIcon className="h-4 w-4" />
            <span className="hidden sm:inline">New CV</span>
          </button>
        )}
        <button type="button" className="palette-trigger" onClick={onOpenPalette} aria-label="Open the command menu">
          <SearchIcon className="h-4 w-4" />
          <span className="hidden md:inline">Search actions</span>
          <kbd>⌘K</kbd>
        </button>
        <button type="button" className="icon-button" aria-label="Settings" title="Settings" onClick={onOpenSettings}>
          <SettingsIcon className="h-4 w-4" />
        </button>
        <ThemeToggle />
      </div>
    </header>
  );
}
