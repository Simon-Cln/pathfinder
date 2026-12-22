'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import AccountDialog from '@/components/AccountDialog';
import CommandPalette, { type Command } from '@/components/CommandPalette';
import ProfilePage from '@/components/ProfilePage';
import Desk from '@/components/desk/Desk';
import Home from '@/components/home/Home';
import Journey from '@/components/Journey';
import Opening from '@/components/Opening';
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
import { useAccount } from '@/hooks/useAccount';
import { useEntry } from '@/hooks/useEntry';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useProfileEdits } from '@/hooks/useProfileEdits';
import { useProfileView } from '@/hooks/useProfileView';
import { useRanking } from '@/hooks/useRanking';
import { useRequest } from '@/hooks/useRequest';
import { useSavedCv } from '@/hooks/useSavedCv';
import { useService } from '@/hooks/useService';
import { useSettings } from '@/hooks/useSettings';
import { useWorkspace } from '@/hooks/useWorkspace';
import { ACCEPTED_EXTENSIONS } from '@/lib/api';
import { textFile } from '@/lib/files';

export default function Page() {
  const [settings, saveSettings] = useSettings();
  const service = useService();
  const [request, saveRequest] = useRequest();
  const [edits, saveEdits] = useProfileEdits();
  const account = useAccount();
  const { cv: savedCv, save: saveCv } = useSavedCv();
  const workspace = useWorkspace(settings, request, edits);
  const { analysis: rawAnalysis, phase, selectedId, analyze, writeLetter, select, reset } = workspace;
  const { analysis, mix, baseMix, setMix, tracking } = useRanking(rawAnalysis);
  const profile = useProfileView();
  const entry = useEntry({
    account,
    settings,
    savedCv,
    health: service.health,
    phase,
    error: workspace.error,
    analyze,
  });
  const { landing, setLanding } = entry;

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [tab, setTab] = useState<DetailTab>('match');
  const fileInput = useRef<HTMLInputElement>(null);
  // Wide screens get the map and its floating windows; narrow ones the list-and-detail layout.
  const wide = useMediaQuery('(min-width: 1024px)');

  // The text of the CV is kept so it does not have to be dropped again next time.
  useEffect(() => {
    if (rawAnalysis) saveCv({ name: rawAnalysis.file_name, text: rawAnalysis.cv_text });
  }, [rawAnalysis, saveCv]);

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
        group: 'Cette offre',
        label: `Rédiger une lettre de motivation pour ${selected.company || selected.title}`,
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
          group: 'Cette offre',
          label: 'Ouvrir l’annonce d’origine',
          icon: <ExternalLinkIcon className="h-4 w-4" />,
          hint: 'O',
          run: () => window.open(selected.url, '_blank', 'noopener,noreferrer'),
        });
      }
    }
    list.push({
      id: 'upload',
      group: 'CV',
      label: 'Analyser un CV depuis un fichier…',
      icon: <UploadIcon className="h-4 w-4" />,
      run: () => fileInput.current?.click(),
    });
    for (const sample of samples) {
      list.push({
        id: `sample-${sample.id}`,
        group: 'CV',
        label: `Essayer l’exemple : ${sample.label}`,
        icon: <DocumentIcon className="h-4 w-4" />,
        run: () => void analyze(textFile(`exemple-${sample.id}`, sample.text)),
      });
    }
    if (analysis) {
      list.push({
        id: 'reset',
        group: 'CV',
        label: 'Fermer cette analyse',
        icon: <PlusIcon className="h-4 w-4" />,
        run: reset,
      });
    }
    if (health?.offers.live) {
      list.push({
        id: 'refresh',
        group: 'Offres',
        label: 'Actualiser les offres en direct',
        icon: <RefreshIcon className="h-4 w-4" />,
        run: () => void refresh(),
      });
    }
    list.push(
      {
        id: 'settings',
        group: 'Application',
        label: 'Réglages : ce que vous cherchez, nom, e-mail',
        icon: <SettingsIcon className="h-4 w-4" />,
        run: () => setSettingsOpen(true),
      },
      {
        id: 'theme',
        group: 'Application',
        label: 'Basculer entre thème clair et thème sombre',
        icon: <MoonIcon className="h-4 w-4" />,
        run: toggleTheme,
      },
    );
    return list;
  }, [selected, analysis, samples, health, refresh, analyze, writeLetter, reset]);

  return (
    <div className={inWorkspace && wide && !profile.open ? 'app app-desk' : 'app'}>
      {(inWorkspace || landing || profile.open) && (
      <TopBar
        service={service}
        mode={inWorkspace || profile.open ? 'app' : 'home'}
        onPrimary={inWorkspace ? reset : () => fileInput.current?.click()}
        onHome={() => {
          profile.close();
          setLanding(true);
          reset();
        }}
        showAsk={inWorkspace && !profile.open}
        request={request}
        refining={workspace.refining}
        onRequest={(next) => {
          saveRequest(next);
          void workspace.refine(next);
        }}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        account={account.available ? account.email : undefined}
        onOpenProfile={profile.show}
        onOpenAccount={() => setAccountOpen(true)}
      />
      )}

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
          if (file) {
            profile.close();
            setLanding(false);
            void analyze(file);
          }
        }}
      />

      {profile.open ? (
        <ProfilePage
          analysis={rawAnalysis}
          savedCv={savedCv}
          edits={edits}
          settings={settings}
          request={request}
          busy={workspace.refining || phase === 'analyzing'}
          onSave={(nextEdits, nextSettings, asked) => {
            saveEdits(nextEdits);
            saveSettings(nextSettings);
            saveRequest(asked);
            void workspace.refine(asked, { settings: nextSettings, edits: nextEdits });
          }}
          onAnalyseSaved={() => {
            if (!savedCv) return;
            profile.close();
            void analyze(textFile(savedCv.name, savedCv.text));
          }}
          onChooseFile={() => fileInput.current?.click()}
          onForgetCv={() => saveCv(null)}
          onBack={profile.close}
        />
      ) : analysis && mix && baseMix && phase === 'workspace' ? (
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
            onMix={setMix}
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
      ) : entry.opening ? (
        <Opening />
      ) : !landing ? (
        <Journey
          settings={settings}
          request={request}
          savedCv={savedCv}
          samples={samples}
          analysing={phase === 'analyzing' ? workspace.fileName : null}
          error={workspace.error}
          offline={health === null}
          fileInput={fileInput}
          account={account}
          gate={entry.gate}
          onWithoutAccount={entry.declineAccount}
          onSave={(next, asked) => {
            saveSettings(next);
            saveRequest(asked);
          }}
          onFile={(file) => void analyze(file)}
        />
      ) : (
        <Home
          service={service}
          analysing={phase === 'analyzing' ? workspace.fileName : null}
          error={workspace.error}
          savedCv={savedCv}
          onForgetCv={() => saveCv(null)}
          onStart={() => setLanding(false)}
          onFile={(file) => void analyze(file)}
        />
      )}

      {accountOpen && <AccountDialog account={account} onClose={() => setAccountOpen(false)} />}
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
