'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Dialog from '@/components/Dialog';
import { AlertIcon, CloseIcon } from '@/components/icons';
import OfferDetail, { type DetailTab } from '@/components/workspace/OfferDetail';
import OfferList, { type SortKey } from '@/components/workspace/OfferList';
import ProfilePanel from '@/components/workspace/ProfilePanel';
import type { LetterState } from '@/hooks/useWorkspace';
import { fold } from '@/lib/format';
import type { Analysis, Match, Tracking } from '@/lib/types';

interface WorkspaceProps {
  analysis: Analysis;
  selectedId: string | null;
  letters: Record<string, LetterState>;
  tab: DetailTab;
  error: string | null;
  tracking: Tracking;
  onSelect: (id: string) => void;
  onTab: (tab: DetailTab) => void;
  onWriteLetter: (match: Match) => void;
  onNewAnalysis: () => void;
}

function searchable(match: Match): string {
  return fold([match.title, match.company, match.location, match.source, ...match.required_skills].join(' '));
}

export default function Workspace({
  analysis,
  selectedId,
  letters,
  tab,
  error,
  tracking,
  onSelect,
  onTab,
  onWriteLetter,
  onNewAnalysis,
}: WorkspaceProps) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('score');
  const [showText, setShowText] = useState(false);
  // Small screens show one pane at a time: the list, or the offer that was opened.
  const [detailOpen, setDetailOpen] = useState(false);
  const filter = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const kept = analysis.matches.filter((match) => {
      const text = searchable(match);
      return words.every((word) => text.includes(word));
    });
    if (sort === 'skills') {
      // An offer that names no skill sorts last.
      return [...kept].sort((a, b) => (b.breakdown.skills ?? -1) - (a.breakdown.skills ?? -1) || b.score - a.score);
    }
    if (sort === 'recent') {
      return [...kept].sort((a, b) => b.posted_at.localeCompare(a.posted_at) || b.score - a.score);
    }
    return kept;
  }, [analysis.matches, query, sort]);

  const selected = analysis.matches.find((match) => match.id === selectedId) ?? null;

  // Keyboard: J/K or arrows move through the list, / filters, 1-3 switch section, L writes the letter.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[data-dialog-open]')) return;
      const target = event.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (typing) {
        if (event.key === 'Escape') target.blur();
        return;
      }
      const index = visible.findIndex((match) => match.id === selectedId);
      const move = (delta: number) => {
        if (visible.length === 0) return;
        const next = index === -1 ? 0 : Math.min(visible.length - 1, Math.max(0, index + delta));
        event.preventDefault();
        onSelect(visible[next].id);
      };
      switch (event.key) {
        case 'j':
        case 'ArrowDown':
          return move(1);
        case 'k':
        case 'ArrowUp':
          return move(-1);
        case '/':
          event.preventDefault();
          return filter.current?.focus();
        case '1':
          return onTab('match');
        case '2':
          return onTab('letter');
        case '3':
          return onTab('offer');
        case 'l':
          if (selected) {
            onTab('letter');
            onWriteLetter(selected);
          }
          return;
        case 'o':
          if (selected?.url) window.open(selected.url, '_blank', 'noopener,noreferrer');
          return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, selectedId, selected, onSelect, onTab, onWriteLetter]);

  return (
    <main className={detailOpen ? 'workspace workspace-detail-open' : 'workspace'}>
      <ProfilePanel analysis={analysis} onShowText={() => setShowText(true)} />

      {analysis.matches.length === 0 ? (
        <section className="pane empty-pane">
          <h2>Aucune offre correspondante</h2>
          <p>{analysis.message}</p>
          <button type="button" className="button" onClick={onNewAnalysis}>
            Essayer un autre CV
          </button>
        </section>
      ) : (
        <>
          <OfferList
            matches={visible}
            total={analysis.matches.length}
            selectedId={selectedId}
            query={query}
            sort={sort}
            filterRef={filter}
            tracking={tracking}
            excluded={analysis.excluded}
            onQuery={setQuery}
            onSort={setSort}
            onSelect={(id) => {
              onSelect(id);
              setDetailOpen(true);
            }}
          />
          {selected && (
            <OfferDetail
              match={selected}
              tab={tab}
              letter={letters[selected.id]}
              tracking={tracking}
              onTab={onTab}
              onWriteLetter={onWriteLetter}
              onBack={() => setDetailOpen(false)}
            />
          )}
        </>
      )}

      <footer className="shortcuts" aria-label="Raccourcis clavier">
        <span>
          <kbd>J</kbd>
          <kbd>K</kbd> naviguer
        </span>
        <span>
          <kbd>/</kbd> filtrer
        </span>
        <span>
          <kbd>L</kbd> rédiger la lettre
        </span>
        <span>
          <kbd>O</kbd> ouvrir l’annonce
        </span>
        <span>
          <kbd>⌘K</kbd> toutes les actions
        </span>
      </footer>

      {error && (
        <p className="toast" role="alert">
          <AlertIcon className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      {showText && (
        <Dialog label={`Texte lu dans ${analysis.file_name}`} onClose={() => setShowText(false)}>
          <header className="dialog-header">
            <div className="min-w-0">
              <h2 className="truncate">{analysis.file_name}</h2>
              <p className="muted">Le texte que PathFinder a extrait et utilisé.</p>
            </div>
            <button type="button" className="icon-button" aria-label="Fermer" onClick={() => setShowText(false)}>
              <CloseIcon className="h-4 w-4" />
            </button>
          </header>
          <div className="dialog-body cv-text">{analysis.cv_text}</div>
        </Dialog>
      )}
    </main>
  );
}
