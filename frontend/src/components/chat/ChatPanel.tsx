'use client';

import { useEffect, useRef } from 'react';
import AnalysisProgress from '@/components/chat/AnalysisProgress';
import AnalysisSummary from '@/components/chat/AnalysisSummary';
import LetterCard from '@/components/chat/LetterCard';
import Typewriter from '@/components/chat/Typewriter';
import UploadZone from '@/components/chat/UploadZone';
import { AlertIcon, DocumentIcon, RefreshIcon, SparkIcon } from '@/components/icons';
import type { ChatMessage } from '@/hooks/useChat';
import type { ServiceState } from '@/hooks/useService';
import { timeAgo } from '@/lib/format';
import type { Match } from '@/lib/types';

interface ChatPanelProps {
  messages: ChatMessage[];
  busy: boolean;
  /** Best score as a percentage, or null before the first analysis. */
  bestMatch: number | null;
  service: ServiceState;
  onFile: (file: File) => void;
  onGenerateLetter: (match: Match) => void;
  onTyped: (id: number) => void;
  onUploadAnother: () => void;
}

/** Messages are revealed in order: whatever follows a bot line waits until it is typed. */
function visibleMessages(messages: ChatMessage[]): ChatMessage[] {
  const pending = messages.findIndex((m) => m.kind === 'bot' && !m.typed);
  return pending === -1 ? messages : messages.slice(0, pending + 1);
}

export default function ChatPanel({
  messages,
  busy,
  bestMatch,
  service,
  onFile,
  onGenerateLetter,
  onTyped,
  onUploadAnother,
}: ChatPanelProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const lastSeenId = useRef(-1);
  const visible = visibleMessages(messages);
  const newestId = visible.length ? visible[visible.length - 1].id : -1;

  // Bring the first message that just appeared into view (the latest one when the panel mounts).
  useEffect(() => {
    const container = scroller.current;
    if (!container || newestId <= lastSeenId.current) return;
    const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-message-id]'));
    const isMount = lastSeenId.current === -1;
    const target = isMount
      ? nodes[nodes.length - 1]
      : nodes.find((node) => Number(node.dataset.messageId) > lastSeenId.current);
    lastSeenId.current = newestId;
    if (!target) return;
    const fits = target.offsetTop + target.offsetHeight <= container.scrollTop + container.clientHeight;
    if (!fits) {
      container.scrollTo({ top: Math.max(0, target.offsetTop - 16), behavior: isMount ? 'auto' : 'smooth' });
    }
  }, [newestId]);

  return (
    <div className="chat-container">
      <div className="chat-header">
        <div>
          <h2 className="chat-title">Chat with PathFinder</h2>
          {service.health === undefined ? (
            <p className="status-pill">
              <span className="status-dot" />
              Connecting…
            </p>
          ) : service.health ? (
            <p className="status-pill status-online">
              <span className="status-dot" />
              {service.health.offers.live
                ? `${service.health.offers.count} live offers · ${Object.keys(service.health.offers.sources).join(', ')} · updated ${timeAgo(service.health.offers.updated_at)}`
                : `${service.health.offers.count} offers · demo catalogue (not live)`}
              {service.health.offers.live && (
                <button
                  type="button"
                  className="icon-button h-6 w-6"
                  aria-label="Refresh the offers"
                  title="Fetch the offers again"
                  disabled={service.refreshing}
                  onClick={() => void service.refresh()}
                >
                  <RefreshIcon className={`h-3.5 w-3.5 ${service.refreshing ? 'animate-spin' : ''}`} />
                </button>
              )}
            </p>
          ) : (
            <p className="status-pill status-offline">
              <span className="status-dot" />
              Analysis service offline
            </p>
          )}
        </div>
        <div className="text-right">
          <div className="numeric text-xl font-semibold">{bestMatch === null ? '–' : `${bestMatch}%`}</div>
          <div className="text-xs text-[--text-tertiary]">Best match</div>
        </div>
      </div>

      <div ref={scroller} className="messages-container" aria-live="polite">
        {visible.map((message) => (
          <div key={message.id} data-message-id={message.id} className={`message ${message.kind}`}>
            {(message.kind === 'bot' || message.kind === 'progress') && (
              <div className="bot-avatar" aria-hidden="true">
                <SparkIcon className="h-3.5 w-3.5" />
              </div>
            )}
            {message.kind === 'bot' && (
              <div className="message-content">
                <Typewriter text={message.text} instant={message.typed} onDone={() => onTyped(message.id)} />
              </div>
            )}
            {message.kind === 'progress' && (
              <div className="message-content">
                <AnalysisProgress label={message.label} />
              </div>
            )}
            {message.kind === 'user' && (
              <div className="message-content">
                <DocumentIcon className="mr-2 inline h-4 w-4 align-text-bottom" />
                {message.text}
              </div>
            )}
            {message.kind === 'upload' && <UploadZone onFile={onFile} disabled={busy} samples={service.samples} />}
            {message.kind === 'error' && (
              <div className="message-content" role="alert">
                <AlertIcon className="mr-2 inline h-4 w-4 align-text-bottom" />
                {message.text}
              </div>
            )}
            {message.kind === 'analysis' && (
              <AnalysisSummary
                analysis={message.analysis}
                busy={busy}
                onGenerateLetter={onGenerateLetter}
                onUploadAnother={onUploadAnother}
              />
            )}
            {message.kind === 'letter' && (
              <LetterCard
                title={message.title}
                company={message.company}
                letter={message.letter}
                typed={message.typed}
                onTyped={() => onTyped(message.id)}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
