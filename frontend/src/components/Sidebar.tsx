import type { ReactNode } from 'react';
import { ClipboardIcon, HomeIcon, SettingsIcon, SparkIcon, TrendIcon, UserIcon } from '@/components/icons';
import ThemeToggle from '@/components/ThemeToggle';
import type { Tab } from '@/lib/types';

interface SidebarProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  /** Average score of the proposed offers, 0-100, or null before the first analysis. */
  matchRate: number | null;
  profileCompletion: number | null;
  matchCount: number;
  greetingName: string;
}

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <HomeIcon className="h-[18px] w-[18px]" /> },
  { id: 'matches', label: 'Your Matches', icon: <ClipboardIcon className="h-[18px] w-[18px]" /> },
  { id: 'profile', label: 'Settings', icon: <SettingsIcon className="h-[18px] w-[18px]" /> },
];

function QuickStat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="stat-item">
      <div className="stat-header">
        <span className="stat-label">{label}</span>
        <span className="stat-value">{value === null ? '–' : `${value}%`}</span>
      </div>
      <div
        className="progress-bar"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? 0}
      >
        <div className="progress-value" style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  );
}

export default function Sidebar({
  activeTab,
  onTabChange,
  matchRate,
  profileCompletion,
  matchCount,
  greetingName,
}: SidebarProps) {
  return (
    <aside className="dashboard-sidebar">
      <div className="flex items-center justify-between">
        <div className="brand">
          <span className="brand-mark">
            <SparkIcon className="h-3.5 w-3.5" />
          </span>
          PathFinder
        </div>
        <div className="lg:hidden">
          <ThemeToggle />
        </div>
      </div>

      <div className="card">
        <div className="mb-4 flex items-center gap-3">
          <div className="profile-avatar flex items-center justify-center">
            <UserIcon className="h-5 w-5 text-[--accent-strong]" />
          </div>
          <div className="min-w-0">
            <h2 className="heading-3 mb-0">Welcome back</h2>
            <p className="caption">{greetingName ? `${greetingName}’s space` : 'Your personal space'}</p>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              className={`nav-item ${activeTab === tab.id ? 'nav-item-active' : ''}`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.id === 'matches' && matchCount > 0 && <span className="nav-count">{matchCount}</span>}
            </button>
          ))}
        </nav>
      </div>

      <div className="stats-card hidden lg:block">
        <div className="mb-5 flex items-center justify-between">
          <h3 className="heading-3 mb-0">Quick Stats</h3>
          <TrendIcon className="h-4 w-4 text-[--text-tertiary]" />
        </div>
        <div className="space-y-5">
          <QuickStat label="Match Rate" value={matchRate} />
          <QuickStat label="Profile Completion" value={profileCompletion} />
        </div>
      </div>

      <div className="sidebar-footer">
        <span>Theme</span>
        <ThemeToggle />
      </div>
    </aside>
  );
}
