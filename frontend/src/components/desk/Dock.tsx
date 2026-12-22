import type { ReactNode } from 'react';
import { DocumentIcon, ListIcon, SlidersIcon, TargetIcon, UserIcon } from '@/components/icons';
import type { WindowId } from '@/hooks/useDesk';

const ITEMS: { id: WindowId; label: string; icon: ReactNode }[] = [
  { id: 'profile', label: 'Profile', icon: <UserIcon className="h-4 w-4" /> },
  { id: 'ranking', label: 'Ranking', icon: <ListIcon className="h-4 w-4" /> },
  { id: 'offer', label: 'Offer', icon: <DocumentIcon className="h-4 w-4" /> },
  { id: 'mixer', label: 'Mixer', icon: <SlidersIcon className="h-4 w-4" /> },
];

interface DockProps {
  open: Record<WindowId, boolean>;
  onToggle: (id: WindowId) => void;
  onResetView: () => void;
}

/** Opens and closes the windows; the only way back to one that was closed. */
export default function Dock({ open, onToggle, onResetView }: DockProps) {
  return (
    <nav className="dock" aria-label="Windows">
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
        </button>
      ))}
      <span className="dock-separator" aria-hidden="true" />
      <button type="button" className="dock-item" onClick={onResetView} title="Put the windows back where they started">
        <TargetIcon className="h-4 w-4" />
        <span>Reset</span>
      </button>
    </nav>
  );
}
