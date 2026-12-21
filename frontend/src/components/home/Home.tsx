'use client';

import { useRef, useState } from 'react';
import { AlertIcon, DocumentIcon, UploadIcon } from '@/components/icons';
import type { ServiceState } from '@/hooks/useService';
import { ACCEPTED_EXTENSIONS } from '@/lib/api';
import { daysAgo } from '@/lib/format';
import type { OfferSummary } from '@/lib/types';

interface HomeProps {
  service: ServiceState;
  /** File being analysed, when a request is running. */
  analysing: string | null;
  error: string | null;
  onFile: (file: File) => void;
}

const STEPS = [
  { title: 'Read', text: 'PDF, DOCX or text, parsed in memory. Nothing is stored, nothing leaves this machine.' },
  { title: 'Understand', text: 'Skills, degree and field are extracted; several models vote on your domain.' },
  { title: 'Rank', text: 'Each offer is scored on meaning, skills and domain, then re-read against your profile.' },
];

function Ticker({ offers, live }: { offers: OfferSummary[]; live: boolean }) {
  if (offers.length === 0) return null;
  // The list is rendered twice so the strip can loop without a gap.
  const loop = [...offers, ...offers];
  return (
    <section className="ticker" aria-label="Latest offers">
      <p className="ticker-label">
        <span className={live ? 'live-dot' : 'live-dot live-dot-off'} />
        {live ? 'Latest offers' : 'Demo catalogue'}
      </p>
      <div className="ticker-viewport">
        <ul className="ticker-track">
          {loop.map((offer, index) => (
            <li key={`${offer.id}-${index}`} aria-hidden={index >= offers.length}>
              <span className="ticker-title">{offer.title}</span>
              <span className="ticker-meta">
                {[offer.company, offer.location, daysAgo(offer.posted_at)].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function Home({ service, analysing, error, onFile }: HomeProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const offline = service.health === null;
  const count = service.health?.offers.count;

  return (
    <main className="home">
      <div className="home-grid" aria-hidden="true" />
      <section className="hero">
        <p className="eyebrow">Internship matching for EFREI students</p>
        <h1 className="display">
          Find the internships that fit you.
          <span> See exactly why each one does.</span>
        </h1>

        {analysing ? (
          <div className="dropzone dropzone-busy" role="status">
            <span className="dropzone-icon">
              <DocumentIcon className="h-5 w-5" />
            </span>
            <p className="dropzone-title">{analysing}</p>
            <p className="dropzone-hint">
              Reading your CV and ranking {count ? `${count} offers` : 'the offers'}…
            </p>
            <span className="indeterminate" aria-hidden="true" />
          </div>
        ) : (
          <div
            className={dragging ? 'dropzone dropzone-active' : 'dropzone'}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files[0];
              if (file) onFile(file);
            }}
          >
            <input
              ref={input}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              accept={ACCEPTED_EXTENSIONS.join(',')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) onFile(file);
              }}
            />
            <span className="dropzone-icon">
              <UploadIcon className="h-5 w-5" />
            </span>
            <p className="dropzone-title">Drop your CV here</p>
            <p className="dropzone-hint">PDF, DOCX or TXT · 5 MB max</p>
            <button type="button" className="button" onClick={() => input.current?.click()}>
              Choose a file
            </button>
          </div>
        )}

        {error && !analysing && (
          <p className="alert" role="alert">
            <AlertIcon className="h-4 w-4 shrink-0" />
            {error}
          </p>
        )}
        {offline && !error && (
          <p className="alert" role="alert">
            <AlertIcon className="h-4 w-4 shrink-0" />
            The analysis service is not reachable. Start it with <code>make dev</code>, then reload.
          </p>
        )}

        {service.samples.length > 0 && !analysing && (
          <div className="samples">
            <span>No CV at hand? Try</span>
            {service.samples.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="chip"
                onClick={() => onFile(new File([sample.text], `sample-${sample.id}.txt`, { type: 'text/plain' }))}
              >
                {sample.label}
              </button>
            ))}
          </div>
        )}
      </section>

      <ol className="steps">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <span className="numeric">0{index + 1}</span>
            <h2>{step.title}</h2>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>

      <Ticker offers={service.recent} live={service.health?.offers.live ?? false} />
    </main>
  );
}
