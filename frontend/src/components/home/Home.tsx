'use client';

import { type RefObject, useState } from 'react';
import IsoCv from '@/components/home/IsoCv';
import { AlertIcon, ArrowIcon } from '@/components/icons';
import Logo from '@/components/Logo';
import type { ServiceState } from '@/hooks/useService';
import { daysAgo } from '@/lib/format';

interface HomeProps {
  service: ServiceState;
  /** File being analysed, when a request is running. */
  analysing: string | null;
  error: string | null;
  /** The page's file input, shared with the top bar and the command menu. */
  fileInput: RefObject<HTMLInputElement | null>;
  onFile: (file: File) => void;
}

const REPOSITORY = 'https://github.com/Simon-Cln/PATHFINDER.ai';

export default function Home({ service, analysing, error, fileInput, onFile }: HomeProps) {
  const [dragging, setDragging] = useState(false);
  const { health, samples, recent } = service;
  const offline = health === null;
  const count = health?.offers.count;
  const live = health?.offers.live ?? false;
  const choose = () => fileInput.current?.click();

  return (
    <main className="home">
      {/* First screen: the one thing to do here, and what it does. */}
      <section className="hero">
        <div className="hero-copy">
          <h1 className="display">
            Find where
            <br />
            you fit.
          </h1>
          <p className="lead">
            Drop your CV. It is read, set against {count ? `${count} ` : ''}internship offers, and you see which ones fit
            you and why.
          </p>

          {samples.length > 0 && (
            <div className="samples">
              <p>No CV at hand? Try one of these.</p>
              <ol>
                {samples.map((sample, index) => (
                  <li key={sample.id}>
                    <button
                      type="button"
                      disabled={analysing !== null}
                      onClick={() => onFile(new File([sample.text], `sample-${sample.id}.txt`, { type: 'text/plain' }))}
                    >
                      <span className="numeric">0{index + 1}</span>
                      {sample.label}
                      <ArrowIcon className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="hero-drop">
          <button
            type="button"
            className={dragging ? 'drop drop-active' : 'drop'}
            disabled={analysing !== null}
            onClick={choose}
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
            <IsoCv busy={analysing !== null} />
            <span className="drop-caption" role={analysing ? 'status' : undefined}>
              {analysing ? (
                <>
                  <span className="drop-title">{analysing}</span>
                  <span>Reading your CV and ranking {count ? `${count} offers` : 'the offers'}…</span>
                </>
              ) : (
                <>
                  <span className="drop-title">
                    Drop your CV here, or choose a file
                    <ArrowIcon className="h-5 w-5" />
                  </span>
                  <span>PDF, DOCX or TXT, up to 5 MB. Read in memory, never stored.</span>
                </>
              )}
            </span>
          </button>

          {(error || offline) && !analysing && (
            <p className="alert" role="alert">
              <AlertIcon className="h-4 w-4 shrink-0" />
              {error ?? (
                <>
                  The analysis service is not reachable. Start it with <code>make dev</code>, then reload.
                </>
              )}
            </p>
          )}
        </div>
      </section>

      {recent.length > 0 && (
        <section className="band" id="offers">
          <div className="band-head">
            <h2 className="headline">{live ? 'Posted lately' : 'Demo catalogue'}</h2>
            <p className="band-note">
              {live
                ? `${count ?? recent.length} current postings, fetched from the sources switched on in the settings.`
                : 'Example offers shipped with the project. Switch a live source on in the settings to get current postings.'}
            </p>
          </div>
          <ul className="offer-table">
            {recent.slice(0, 7).map((offer) => (
              <li key={offer.id}>
                <span className="offer-table-title">{offer.title}</span>
                <span>{offer.company}</span>
                <span>{offer.location}</span>
                <span className="numeric">{daysAgo(offer.posted_at) || '–'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="band about" id="about">
        <h2 className="headline">About this project</h2>
        <div className="about-body">
          <p>
            PathFinder is a student project from EFREI. Its tokenizer and its small transformer are written from
            scratch; two compact pretrained models add meaning-based matching. Everything runs on the machine that
            hosts it.
          </p>
          <p>
            Scores are a reading aid, not a verdict: the models were trained on synthetic CVs, and no benchmark judged
            by people exists yet. Each score comes with the reasons behind it so you can disagree with it.
          </p>
          <a className="arrow-link" href={REPOSITORY} target="_blank" rel="noopener noreferrer">
            Source code and measurements
            <ArrowIcon className="h-4 w-4" />
          </a>
        </div>
      </section>

      <footer className="foot">
        <Logo className="logo-large" />
        <p>Built for EFREI students.</p>
      </footer>
    </main>
  );
}
