import type { ReactNode } from 'react';
import { ClipboardIcon, DocumentIcon, ListIcon, SlidersIcon, TargetIcon, UserIcon } from '@/components/icons';
import type { WindowId } from '@/hooks/useDesk';

const ITEMS: { id: WindowId; label: string; icon: ReactNode }[] = [
  { id: 'ranking', label: 'Shortlist', icon: <ListIcon className="h-4 w-4" /> },
  { id: 'offer', label: 'Offer', icon: <DocumentIcon className="h-4 w-4" /> },
  { id: 'tracker', label: 'Applications', icon: <ClipboardIcon className="h-4 w-4" /> },
  { id: 'profile', label: 'Profile', icon: <UserIcon className="h-4 w-4" /> },
  { id: 'mixer', label: 'Mixer', icon: <SlidersIcon className="h-4 w-4" /> },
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
    <nav className="dock" aria-label="Windows" style={centre ? { left: centre } : undefined}>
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
      <button type="button" className="dock-item" onClick={onResetView} title="Put the windows back where they started">
        <TargetIcon className="h-4 w-4" />
        <span className="sr-only">Reset the windows</span>
      </button>
    </nav>
  );
}
