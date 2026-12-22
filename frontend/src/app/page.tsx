'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import CommandPalette, { type Command } from '@/components/CommandPalette';
import Desk from '@/components/desk/Desk';
import Home from '@/components/home/Home';
import {
  BoltIcon,
  DocumentIcon,
  ExternalLinkIcon,
  MoonIcon,
  PlusIcon,
  RefreshIcon,
  SettingsIcon,
  UploadIcon,
} from '@/components/icons';
import SettingsDialog from '@/components/SettingsDialog';
import { toggleTheme } from '@/components/ThemeToggle';
import TopBar from '@/components/TopBar';
import type { DetailTab } from '@/components/workspace/OfferDetail';
import Workspace from '@/components/workspace/Workspace';
import { useApplications } from '@/hooks/useApplications';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useSeenOffers } from '@/hooks/useSeenOffers';
import { useService } from '@/hooks/useService';
import { useSettings } from '@/hooks/useSettings';
import { useWorkspace } from '@/hooks/useWorkspace';
import { ACCEPTED_EXTENSIONS } from '@/lib/api';
import { defaultMix, type Mix, rescore } from '@/lib/scoring';
import { describeExcluded, shortlisted } from '@/lib/shortlist';
import type { Tracking } from '@/lib/types';

export default function Page() {
  const [settings, saveSettings] = useSettings();
  const service = useService();
  const workspace = useWorkspace(settings);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tab, setTab] = useState<DetailTab>('match');
  const fileInput = useRef<HTMLInputElement>(null);

  const { analysis: rawAnalysis, phase, selectedId, analyze, writeLetter, select, reset } = workspace;
  // Wide screens get the map and its floating windows; narrow ones the list-and-detail layout.
  const wide = useMediaQuery('(min-width: 1024px)');

  // The mix set on the faders, kept only for the analysis it was set on.
  const [mixState, setMixState] = useState<{ analysis: unknown; mix: Mix } | null>(null);
  const baseMix = useMemo(() => (rawAnalysis ? defaultMix(rawAnalysis.weights) : null), [rawAnalysis]);
  const mix = mixState && mixState.analysis === rawAnalysis ? mixState.mix : baseMix;
  // Every screen reads the offers re-scored under the current mix, best first.
  const analysis = useMemo(() => {
    if (!rawAnalysis || !mix) return rawAnalysis;
    const left = describeExcluded(rawAnalysis.excluded);
    return {
      ...rawAnalysis,
      matches: rescore(rawAnalysis.matches, mix, rawAnalysis.weights),
      // Nothing to show because of the filters, not because of the CV: say which ones.
      message:
        rawAnalysis.matches.length === 0 && left
          ? `Of the ${rawAnalysis.offers_total} offers available, ${left}. Widen what you are looking for in Settings, or switch on a source that covers it.`
          : rawAnalysis.message,
    };
  }, [rawAnalysis, mix]);
  const fresh = useSeenOffers(rawAnalysis);
  const { applications, setStatus } = useApplications();
  const tracking = useMemo<Tracking>(
    () => ({
      shortlisted: analysis ? shortlisted(analysis.matches, analysis.shortlist) : new Set<string>(),
      fresh,
      applications,
      onStatus: setStatus,
    }),
    [analysis, fresh, applications, setStatus],
  );
  const selected = analysis?.matches.find((match) => match.id === selectedId) ?? null;
  const inWorkspace = Boolean(analysis && phase === 'workspace');

  // ⌘K / Ctrl+K opens the command menu from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Home and workspace are different screens: each one starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  const { samples, health, refresh } = service;
  const commands = useMemo<Command[]>(() => {
    const list: Command[] = [];
    if (selected) {
      list.push({
        id: 'letter',
        group: 'This offer',
        label: `Write a cover letter for ${selected.company || selected.title}`,
        icon: <BoltIcon className="h-4 w-4" />,
        hint: 'L',
        run: () => {
          setTab('letter');
          void writeLetter(selected);
        },
      });
      if (selected.url) {
        list.push({
          id: 'open',
          group: 'This offer',
          label: 'Open the original posting',
          icon: <ExternalLinkIcon className="h-4 w-4" />,
          hint: 'O',
          run: () => window.open(selected.url, '_blank', 'noopener,noreferrer'),
        });
      }
    }
    list.push({
      id: 'upload',
      group: 'CV',
      label: 'Analyse a CV from a file…',
      icon: <UploadIcon className="h-4 w-4" />,
      run: () => fileInput.current?.click(),
    });
    for (const sample of samples) {
      list.push({
        id: `sample-${sample.id}`,
        group: 'CV',
        label: `Try the sample: ${sample.label}`,
        icon: <DocumentIcon className="h-4 w-4" />,
        run: () => void analyze(new File([sample.text], `sample-${sample.id}.txt`, { type: 'text/plain' })),
      });
    }
    if (analysis) {
      list.push({
        id: 'reset',
        group: 'CV',
        label: 'Close this analysis',
        icon: <PlusIcon className="h-4 w-4" />,
        run: reset,
      });
    }
    if (health?.offers.live) {
      list.push({
        id: 'refresh',
        group: 'Offers',
        label: 'Fetch the live offers again',
        icon: <RefreshIcon className="h-4 w-4" />,
        run: () => void refresh(),
      });
    }
    list.push(
      {
        id: 'settings',
        group: 'App',
        label: 'Settings: what you are looking for, name, email',
        icon: <SettingsIcon className="h-4 w-4" />,
        run: () => setSettingsOpen(true),
      },
      {
        id: 'theme',
        group: 'App',
        label: 'Switch between light and dark',
        icon: <MoonIcon className="h-4 w-4" />,
        run: toggleTheme,
      },
    );
    return list;
  }, [selected, analysis, samples, health, refresh, analyze, writeLetter, reset]);

  return (
    <div className={inWorkspace && wide ? 'app app-desk' : 'app'}>
      <TopBar
        service={service}
        mode={inWorkspace ? 'app' : 'home'}
        onPrimary={inWorkspace ? reset : () => fileInput.current?.click()}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* One file input for the command menu, so "Analyse a CV" works from any screen. */}
      <input
        ref={fileInput}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        accept={ACCEPTED_EXTENSIONS.join(',')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void analyze(file);
        }}
      />

      {analysis && mix && baseMix && phase === 'workspace' ? (
        wide ? (
          <Desk
            analysis={analysis}
            selectedId={selectedId}
            letters={workspace.letters}
            tab={tab}
            mix={mix}
            defaultMix={baseMix}
            error={workspace.error}
            tracking={tracking}
            onOpenSettings={() => setSettingsOpen(true)}
            onMix={(next) => setMixState({ analysis: rawAnalysis, mix: next })}
            onSelect={(id) => {
              select(id);
              setTab('match');
            }}
            onTab={setTab}
            onWriteLetter={(match) => void writeLetter(match)}
            onNewAnalysis={reset}
          />
        ) : (
          <Workspace
            analysis={analysis}
            selectedId={selectedId}
            letters={workspace.letters}
            tab={tab}
            error={workspace.error}
            tracking={tracking}
            onSelect={(id) => {
              select(id);
              setTab('match');
            }}
            onTab={setTab}
            onWriteLetter={(match) => void writeLetter(match)}
            onNewAnalysis={reset}
          />
        )
      ) : (
        <Home
          service={service}
          analysing={phase === 'analyzing' ? workspace.fileName : null}
          error={workspace.error}
          fileInput={fileInput}
          onFile={(file) => void analyze(file)}
        />
      )}

      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}
      {settingsOpen && (
        <SettingsDialog
          settings={settings}
          health={health}
          onSave={saveSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
