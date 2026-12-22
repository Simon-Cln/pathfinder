'use client';

import { useState } from 'react';
import Contours from '@/components/home/Contours';
import { AlertIcon } from '@/components/icons';
import Logo from '@/components/Logo';
import { useScrollMotion } from '@/hooks/useScrollMotion';
import type { ServiceState } from '@/hooks/useService';
import { textFile } from '@/lib/files';
import { daysAgo } from '@/lib/format';

interface HomeProps {
  service: ServiceState;
  /** File being analysed, when a request is running. */
  analysing: string | null;
  error: string | null;
  /** The CV analysed last time, kept in the browser (and in the account when signed in). */
  savedCv: { name: string; text: string } | null;
  onForgetCv: () => void;
  /** Opens the way in (the questions, then the CV). */
  onStart: () => void;
  onFile: (file: File) => void;
}

const REPOSITORY = 'https://github.com/Simon-Cln/PATHFINDER.ai';

export default function Home({
  service,
  analysing,
  error,
  savedCv,
  onForgetCv,
  onStart,
  onFile,
}: HomeProps) {
  const [dragging, setDragging] = useState(false);
  useScrollMotion();
  const { health, recent } = service;
  const offline = health === null;
  const live = health?.offers.live ?? false;

  return (
    <main className="home">
      {/* First screen: one headline, one paragraph, one action, over the map. */}
      <section
        className={dragging ? 'hero hero-dragging' : 'hero'}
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
        {/* Left: the words and the one action. Right: the map, at night. */}
        <div className="hero-text">
          <p className="label">Recherche de stage, d’alternance et d’emploi</p>
          <h1 className="display">
            Trouvez
            <br />
            votre place.
          </h1>
          <p className="lead">
            Déposez votre CV. L’outil le compare aux offres en cours et vous montre celles qui vous correspondent,
            avec les raisons.
          </p>
          <div className="hero-actions">
            <button type="button" className="hero-cta" disabled={analysing !== null} onClick={onStart}>
              {analysing ? 'Lecture de votre CV…' : 'Commencer'}
            </button>
            {savedCv && !analysing && (
              <button
                type="button"
                className="hero-second"
                onClick={() => onFile(textFile(savedCv.name, savedCv.text))}
              >
                Reprendre mon CV
              </button>
            )}
          </div>
          {savedCv && !analysing && (
            <p className="hero-saved">
              {savedCv.name}
              <button type="button" onClick={onForgetCv}>
                Oublier
              </button>
            </p>
          )}
          {(error || offline) && !analysing && (
            <p className="alert" role="alert">
              <AlertIcon className="h-4 w-4 shrink-0" />
              {error ?? (
                <>
                  Le service d’analyse est injoignable. Lancez-le avec <code>make dev</code>, puis rechargez la page.
                </>
              )}
            </p>
          )}
          <a className="hero-scroll" href="#offers">
            Voir les offres récentes
          </a>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <Contours />
        </div>
      </section>

      {recent.length > 0 && (
        <section className="band" id="offers">
          <div className="band-head reveal">
            <h2 className="headline">
              {live ? 'Offres récentes' : 'Catalogue de démonstration'}
            </h2>
            <p className="band-note">
              {live
                ? 'Les dernières offres récupérées auprès des sources activées dans les réglages.'
                : 'Offres d’exemple fournies avec le projet. Activez une source en direct dans les réglages pour obtenir des offres en cours.'}
            </p>
          </div>
          {/* A ledger: one line per offer, read across. */}
          <div className="ledger reveal">
            <p className="ledger-head label">
              <span>Poste</span>
              <span>Entreprise</span>
              <span>Lieu</span>
              <span>Publiée</span>
            </p>
            <ul>
              {recent.slice(0, 7).map((offer, index) => (
                <li key={offer.id} style={{ transitionDelay: `${120 + index * 45}ms` }}>
                  <span className="ledger-title">{offer.title}</span>
                  <span>{offer.company}</span>
                  <span>{offer.location}</span>
                  <span>{daysAgo(offer.posted_at) || '–'}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="band about" id="about">
        <h2 className="headline reveal">À propos</h2>
        <div className="about-body reveal">
          <p>
            PathFinder est un projet open source. Son tokenizer et son petit transformer sont écrits de zéro ; deux
            modèles préentraînés compacts ajoutent la correspondance par le sens. Votre CV n’est envoyé à aucun
            modèle ni à aucun site d’offres.
          </p>
          <p>
            Les scores sont une aide à la lecture, pas un verdict : les modèles ont été entraînés sur des CV
            synthétiques, et la seule référence jugée par une personne tient en quelques dizaines de réponses.
            Chaque score est donné avec ses raisons, pour que vous puissiez le contester.
          </p>
          <a className="hero-second" href={REPOSITORY} target="_blank" rel="noopener noreferrer">
            Code source et mesures
          </a>
        </div>
      </section>

      <footer className="foot reveal">
        <Logo className="logo-large" />
        <p>Votre CV est lu sur cette machine et gardé pour vous seul.</p>
      </footer>
    </main>
  );
}
