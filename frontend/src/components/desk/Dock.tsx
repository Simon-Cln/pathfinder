import type { ReactNode } from 'react';
import { ClipboardIcon, DocumentIcon, ListIcon, SlidersIcon, TargetIcon, UserIcon } from '@/components/icons';
import type { WindowId } from '@/hooks/useDesk';

const ITEMS: { id: WindowId; label: string; icon: ReactNode }[] = [
  { id: 'ranking', label: 'Classement', icon: <ListIcon className="h-4 w-4" /> },
  { id: 'offer', label: 'Offre', icon: <DocumentIcon className="h-4 w-4" /> },
  { id: 'tracker', label: 'Candidatures', icon: <ClipboardIcon className="h-4 w-4" /> },
  { id: 'profile', label: 'Profil', icon: <UserIcon className="h-4 w-4" /> },
  { id: 'mixer', label: 'Mixage', icon: <SlidersIcon className="h-4 w-4" /> },
];

interface DockProps {
  open: Record<WindowId, boolean>;
  onToggle: (id: WindowId) => void;
  /** Applications being followed, shown on their button. */
  followed: number;
  onResetView: () => void;
  /** Horizontal centre of the space left between the windows. */
  centre?: number;
}

/** Opens and closes the windows; the only way back to one that was closed. */
export default function Dock({ open, onToggle, followed, onResetView, centre }: DockProps) {
  return (
    <nav className="dock" aria-label="Fenêtres" style={centre ? { left: centre } : undefined}>
      {ITEMS.map(({ id, label, icon }) => (
        <button
          key={id}
          type="button"
          className={open[id] ? 'dock-item dock-item-open' : 'dock-item'}
          aria-pressed={open[id]}
          onClick={() => onToggle(id)}
        >
          {icon}
          <span>{label}</span>
          {id === 'tracker' && followed > 0 && <span className="dock-count numeric">{followed}</span>}
        </button>
      ))}
      <span className="dock-separator" aria-hidden="true" />
      <button type="button" className="dock-item" onClick={onResetView} title="Remettre les fenêtres à leur place d’origine">
        <TargetIcon className="h-4 w-4" />
        <span className="sr-only">Réinitialiser les fenêtres</span>
      </button>
    </nav>
  );
}
