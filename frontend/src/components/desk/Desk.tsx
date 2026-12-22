'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Dock from '@/components/desk/Dock';
import Mixer from '@/components/desk/Mixer';
import OfferRail from '@/components/desk/OfferRail';
import Relief from '@/components/desk/Relief';
import Tracker from '@/components/desk/Tracker';
import Window from '@/components/desk/Window';
import Dialog from '@/components/Dialog';
import { AlertIcon, CloseIcon } from '@/components/icons';
import OfferDetail, { type DetailTab } from '@/components/workspace/OfferDetail';
import OfferList, { type SortKey } from '@/components/workspace/OfferList';
import ProfilePanel from '@/components/workspace/ProfilePanel';
import { MIXER_HEIGHT, useDesk, WINDOW_WIDTH, type WindowId } from '@/hooks/useDesk';
import { useOfferKeys } from '@/hooks/useOfferKeys';
import type { LetterState } from '@/hooks/useWorkspace';
import { fold, initials, percent } from '@/lib/format';
import type { Mix } from '@/lib/scoring';
import type { Analysis, Match, Tracking } from '@/lib/types';

interface DeskProps {
  /** The analysis with its offers re-scored under the current mix, best first. */
  analysis: Analysis;
  selectedId: string | null;
  letters: Record<string, LetterState>;
  tab: DetailTab;
  mix: Mix;
  defaultMix: Mix;
  error: string | null;
  tracking: Tracking;
  onMix: (mix: Mix) => void;
  onSelect: (id: string) => void;
  onTab: (tab: DetailTab) => void;
  onWriteLetter: (match: Match) => void;
  onNewAnalysis: () => void;
  onOpenSettings: () => void;
}

/** Height kept at the bottom of the desk for the row of offer cards. */
const RAIL_HEIGHT = 266;

const TITLES: Record<WindowId, string> = {
  profile: 'Profil',
  offer: 'Offre',
  mixer: 'Mixage',
  ranking: 'Classement',
  tracker: 'Candidatures',
};

export default function Desk({
  analysis,
  selectedId,
  letters,
  tab,
  mix,
  defaultMix,
  error,
  tracking,
  onMix,
  onSelect,
  onTab,
  onWriteLetter,
  onNewAnalysis,
  onOpenSettings,
}: DeskProps) {
  const desk = useDesk();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('score');
  const [showText, setShowText] = useState(false);
  const filter = useRef<HTMLInputElement>(null);

  const { matches } = analysis;
  const selected = matches.find((match) => match.id === selectedId) ?? null;
  const modelsOn = matches.some((match) => match.breakdown.semantic !== null);

  const listed = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const kept = matches.filter((match) => {
      const text = fold([match.title, match.company, match.location, match.source, ...match.required_skills].join(' '));
      return words.every((word) => text.includes(word));
    });
    if (sort === 'skills') {
      return [...kept].sort((a, b) => (b.breakdown.skills ?? -1) - (a.breakdown.skills ?? -1) || b.score - a.score);
    }
    if (sort === 'recent') {
      return [...kept].sort((a, b) => b.posted_at.localeCompare(a.posted_at) || b.score - a.score);
    }
    return kept;
  }, [matches, query, sort]);

  const { setOpen } = desk;
  const select = useCallback(
    (id: string) => {
      onSelect(id);
      setOpen('offer', true);
    },
    [onSelect, setOpen],
  );
  const focusFilter = useCallback(() => {
    setOpen('ranking', true);
    // The field only exists once the window is open.
    window.setTimeout(() => filter.current?.focus(), 0);
  }, [setOpen]);

  useOfferKeys({ offers: matches, selected, onSelect: select, onTab, onWriteLetter, onFilter: focusFilter });

  const { layout } = desk;
  const z = (id: WindowId) => 10 + desk.order.indexOf(id);
  // Space the docked windows take on each side, so the map centres in what is left.
  const insetLeft =
    (layout?.ranking.open ? WINDOW_WIDTH.ranking + 24 : 0) +
    (layout && (layout.profile.open || layout.mixer.open) ? WINDOW_WIDTH.profile + 12 : 0);
  const followed = Object.keys(tracking.applications).length;
  const filteredOut = Object.values(analysis.excluded).reduce((sum, count) => sum + count, 0);
  const available = useMemo(() => new Set(matches.map((match) => match.id)), [matches]);
  const insetRight = layout?.offer.open && selected ? WINDOW_WIDTH.offer + 24 : 0;

  const frame = (id: WindowId) => ({
    title: TITLES[id],
    x: layout![id].x,
    y: layout![id].y,
    width: WINDOW_WIDTH[id],
    zIndex: z(id),
    onMove: (x: number, y: number) => desk.move(id, x, y),
    onFocus: () => desk.focus(id),
    onClose: () => desk.setOpen(id, false),
  });

  return (
    <main className="desk">
      {matches.length > 0 ? (
        <Relief
          matches={matches}
          selectedId={selectedId}
          origin={analysis.origin}
          you={initials(analysis.profile.name)}
          insetLeft={insetLeft}
          insetRight={insetRight}
          insetBottom={RAIL_HEIGHT}
          shortlisted={tracking.shortlisted}
          onSelect={select}
        />
      ) : (
        <section className="desk-empty">
          <h2>{filteredOut > 0 ? 'Aucune offre ne passe vos filtres' : 'Aucune offre correspondante'}</h2>
          <p>{analysis.message}</p>
          {filteredOut > 0 ? (
            <button type="button" className="button" onClick={onOpenSettings}>
              Modifier les filtres
            </button>
          ) : (
            <button type="button" className="button" onClick={onNewAnalysis}>
              Essayer un autre CV
            </button>
          )}
        </section>
      )}

      {layout && (
        <>
          {layout.profile.open && (
            <Window
              {...frame('profile')}
              // Stops above the mixer when both sit in the left column.
              maxHeight={layout.mixer.open ? `calc(100vh - var(--topbar) - ${MIXER_HEIGHT + 36}px)` : undefined}
              meta={`${analysis.domain.domain} · ${percent(analysis.domain.confidence)} %`}>
              <ProfilePanel analysis={analysis} onShowText={() => setShowText(true)} />
            </Window>
          )}
          {layout.mixer.open && matches.length > 0 && (
            <Window {...frame('mixer')} meta="ce qui compte">
              <Mixer mix={mix} defaults={defaultMix} modelsOn={modelsOn} requestOn={Boolean(analysis.request)} onChange={onMix} />
            </Window>
          )}
          {layout.ranking.open && matches.length > 0 && (
            <Window
              {...frame('ranking')}
              // Leaves the dock reachable under it.
              maxHeight={`calc(100vh - var(--topbar) - ${RAIL_HEIGHT + 80}px)`}
              meta="les offres retenues pour vous">
              <OfferList
                matches={listed}
                total={matches.length}
                selectedId={selectedId}
                query={query}
                sort={sort}
                filterRef={filter}
                tracking={tracking}
                excluded={analysis.excluded}
                onQuery={setQuery}
                onSort={setSort}
                onSelect={select}
              />
            </Window>
          )}
          {layout.offer.open && selected && (
            <Window
              {...frame('offer')}
              maxHeight="calc(100vh - var(--topbar) - 24px)"
              meta={`nº ${matches.findIndex((match) => match.id === selected.id) + 1}`}
            >
              <OfferDetail
                match={selected}
                tab={tab}
                letter={letters[selected.id]}
                tracking={tracking}
                onTab={onTab}
                onWriteLetter={onWriteLetter}
                onBack={() => desk.setOpen('offer', false)}
              />
            </Window>
          )}
          {layout.tracker.open && (
            <Window {...frame('tracker')} maxHeight="calc(100vh - var(--topbar) - 140px)" meta={`${followed} ${followed > 1 ? 'suivies' : 'suivie'}`}>
              <Tracker
                applications={tracking.applications}
                available={available}
                onStatus={tracking.onStatus}
                onSelect={select}
              />
            </Window>
          )}
          <Dock
            open={{
              profile: layout.profile.open,
              offer: layout.offer.open,
              mixer: layout.mixer.open,
              ranking: layout.ranking.open,
              tracker: layout.tracker.open,
            }}
            followed={followed}
            onToggle={desk.toggle}
            onResetView={desk.reset}
          />
        </>
      )}

      {matches.length > 0 && (
        <OfferRail
          matches={matches}
          selectedId={selectedId}
          tracking={tracking}
          terms={analysis.request_terms}
          right={insetRight}
          onSelect={select}
          onViewAll={() => desk.setOpen('ranking', true)}
        />
      )}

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
