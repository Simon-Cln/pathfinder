'use client';

import { MotionConfig } from 'framer-motion';
import { useState } from 'react';
import ChatPanel from '@/components/chat/ChatPanel';
import { BadgeIcon, ChartIcon, StackIcon } from '@/components/icons';
import MatchesView from '@/components/matches/MatchesView';
import SettingsView from '@/components/settings/SettingsView';
import Sidebar from '@/components/Sidebar';
import StatCard from '@/components/StatCard';
import { useChat } from '@/hooks/useChat';
import { useService } from '@/hooks/useService';
import { useSettings } from '@/hooks/useSettings';
import { average, firstName, percent } from '@/lib/format';
import type { Match, Tab } from '@/lib/types';

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [settings, saveSettings] = useSettings();
  const chat = useChat(settings);
  const service = useService();

  const { analysis } = chat;
  const matches = analysis?.matches ?? [];
  const busy = chat.status !== 'idle';
  const bestMatch = matches.length ? percent(matches[0].score) : null;
  const matchRate = matches.length ? percent(average(matches.map((match) => match.score))) : null;
  const completeness = analysis ? analysis.profile.completeness : null;

  const generateLetter = (match: Match) => {
    setActiveTab('dashboard');
    void chat.requestLetter(match);
  };
  const uploadAnother = () => {
    setActiveTab('dashboard');
    chat.requestUpload();
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell">
        <Sidebar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          matchRate={analysis ? (matchRate ?? 0) : null}
          profileCompletion={completeness}
          matchCount={matches.length}
          greetingName={firstName(settings.name || analysis?.profile.name || '')}
        />

        <main className="min-w-0 flex-1 p-4 sm:p-8">
          <div className="mx-auto max-w-7xl">
            {activeTab === 'dashboard' && (
              <>
                <div className="fade-up mb-8 flex flex-col items-start gap-2">
                  <h1 className="heading-1 mb-0">Dashboard</h1>
                  <p className="body-large">Chat with PathFinder to find your perfect internship match</p>
                </div>

                <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
                  <StatCard
                    icon={<StackIcon className="h-5 w-5" />}
                    value={analysis ? String(matches.length) : '–'}
                    label="Total Matches"
                    caption="Internships found"
                    delay={0.1}
                  />
                  <StatCard
                    icon={<BadgeIcon className="h-5 w-5" />}
                    value={bestMatch === null ? '–' : `${bestMatch}%`}
                    label="Best Match"
                    caption="Matching score"
                    progress={bestMatch}
                    delay={0.2}
                  />
                  <StatCard
                    icon={<ChartIcon className="h-5 w-5" />}
                    value={completeness === null ? '–' : `${completeness}%`}
                    label="Profile Strength"
                    caption="Based on your CV"
                    progress={completeness}
                    delay={0.3}
                  />
                </div>

                <ChatPanel
                  messages={chat.messages}
                  busy={busy}
                  bestMatch={bestMatch}
                  service={service}
                  onFile={chat.analyze}
                  onGenerateLetter={generateLetter}
                  onTyped={chat.markTyped}
                  onUploadAnother={uploadAnother}
                />
              </>
            )}

            {activeTab === 'matches' && (
              <MatchesView
                analysis={analysis}
                busy={busy}
                onGenerateLetter={generateLetter}
                onGoToDashboard={uploadAnother}
              />
            )}

            {activeTab === 'profile' && (
              <SettingsView
                settings={settings}
                onSave={saveSettings}
                profile={analysis?.profile ?? null}
                health={service.health}
              />
            )}
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
