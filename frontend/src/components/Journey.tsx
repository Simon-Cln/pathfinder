'use client';

import { type FormEvent, type RefObject, useEffect, useState } from 'react';
import Contours from '@/components/home/Contours';
import { AlertIcon, ArrowIcon, ArrowLeftIcon } from '@/components/icons';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';
import ConfirmEmail from '@/components/ConfirmEmail';
import { type Account, CONFIRM_EMAIL } from '@/hooks/useAccount';
import { CONTRACTS, EXPERIENCE } from '@/lib/shortlist';
import { textFile } from '@/lib/files';
import type { UserSettings } from '@/lib/types';

/*
 * The way in: five questions, one per screen, asked over the map. Which way, from what level,
 * where, towards what, and from where (the CV). The answers are the person's search; the CV starts it.
 */

const STEPS = ['Voie', 'Niveau', 'Lieu', 'Cap', 'Départ'];
const PLACES = ['Paris', 'Lyon', 'Toulouse', 'Nantes', 'Lille', 'Bordeaux', 'Rennes', 'Grenoble'];
const SUBJECTS = ['computer vision', 'NLP et LLM', 'data engineering', 'cybersécurité', 'développement web', 'DevOps et cloud'];

interface JourneyProps {
  settings: UserSettings;
  request: string;
  savedCv: { name: string; text: string } | null;
  samples: { id: string; label: string; text: string }[];
  /** Name of the file being read, while an analysis runs. */
  analysing: string | null;
  error: string | null;
  offline: boolean;
  fileInput: RefObject<HTMLInputElement | null>;
  account: Account;
  /** True when the person must first say who they are: sign in, or go on without an account. */
  gate: boolean;
  onWithoutAccount: () => void;
  /** Stores the answers; called before the CV is read. */
  onSave: (settings: UserSettings, request: string) => void;
  onFile: (file: File) => void;
}

export default function Journey({
  settings,
  request,
  savedCv,
  samples,
  analysing,
  error,
  offline,
  fileInput,
  account,
  gate,
  onWithoutAccount,
  onSave,
  onFile,
}: JourneyProps) {
  const [step, setStep] = useState(0);
  const [contracts, setContracts] = useState(settings.contracts);
  const [experience, setExperience] = useState(settings.experience);
  const [location, setLocation] = useState(settings.location);
  const [strict, setStrict] = useState(settings.strictLocation);
  const [country, setCountry] = useState(settings.country);
  const [wish, setWish] = useState(request);
  const [dragging, setDragging] = useState(false);
  // The way in starts with who you are: an account first, unless the person would rather not.
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // True once an account has been created and its address awaits confirmation.
  const [sent, setSent] = useState(false);
  const enter = async (action: (email: string, password: string) => Promise<string | null>) => {
    setBusy(true);
    const result = await action(email.trim(), password);
    setBusy(false);
    if (result === CONFIRM_EMAIL) {
      setSent(true);
      setMessage(null);
    } else {
      setMessage(result);
    }
  };
  const signIn = (event: FormEvent) => {
    event.preventDefault();
    void enter(account.signIn);
  };

  // Someone who has already answered comes straight to the last question: their CV.
  useEffect(() => {
    if (settings.onboarded) setStep(STEPS.length - 1);
  }, [settings.onboarded]);
  useEffect(() => setContracts(settings.contracts), [settings.contracts]);
  useEffect(() => setLocation(settings.location), [settings.location]);
  useEffect(() => setExperience(settings.experience), [settings.experience]);
  useEffect(() => setWish(request), [request]);

  const last = step === STEPS.length - 1;
  const answers = (): UserSettings => ({
    ...settings,
    contracts,
    experience,
    location: location.trim(),
    strictLocation: strict && Boolean(location.trim()),
    country,
    onboarded: true,
  });
  const next = () => {
    if (step === STEPS.length - 2) onSave(answers(), wish.trim());
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
  };
  const start = (file: File) => {
    onSave(answers(), wish.trim());
    onFile(file);
  };
  const toggle = (key: string) =>
    setContracts((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));

  // Enter moves on, except on the last screen where the CV decides.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || gate || last || (step === 0 && contracts.length === 0)) return;
      if ((event.target as HTMLElement).tagName === 'BUTTON') return;
      event.preventDefault();
      next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <main
      className={dragging ? 'journey journey-dragging' : 'journey'}
      onDragOver={(event) => {
        if (!last) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        if (!last) return;
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) start(file);
      }}
    >
      <Contours />

      <header className="journey-top">
        <Logo />
        <ThemeToggle />
      </header>

      {gate ? (
        <section className="journey-stage journey-gate">
          <div>
            <h1 className="journey-question">
              Trouvez
              <br />
              votre voie.
            </h1>
            <p className="journey-hint">
              Dites ce que vous cherchez, déposez votre CV : vous obtenez les quelques offres qui valent une
              candidature, et pourquoi.
            </p>
          </div>
          {sent ? (
            <div className="gate">
              <ConfirmEmail
                email={email.trim()}
                busy={busy}
                problem={message}
                onSignIn={() => void enter(account.signIn)}
                onBack={() => {
                  setSent(false);
                  setMessage(null);
                }}
              />
            </div>
          ) : (
          <form className="gate" onSubmit={signIn}>
            <p className="gate-title">Votre espace</p>
            <p className="muted">
              Un compte garde votre CV, votre recherche et vos candidatures, et vous les rend sur tous vos appareils.
            </p>
            <div>
              <label className="field-label" htmlFor="gate-email">
                E-mail
              </label>
              <input id="gate-email" type="email" required autoFocus autoComplete="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="gate-password">
                Mot de passe
              </label>
              <input id="gate-password" type="password" required minLength={8} autoComplete="current-password" className="input" value={password} onChange={(event) => setPassword(event.target.value)} />
              <p className="field-hint">Huit caractères ou plus.</p>
            </div>
            {message && (
              <p className="alert" role="alert">
                <AlertIcon className="h-4 w-4 shrink-0" />
                {message}
              </p>
            )}
            <div className="gate-actions">
              <button type="submit" className="button journey-next" disabled={busy}>
                Se connecter
                <ArrowIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="ghost-button"
                disabled={busy || !email.trim() || password.length < 8}
                onClick={() => void enter(account.signUp)}
              >
                Créer un compte
              </button>
            </div>
            <button type="button" className="link-button" onClick={onWithoutAccount}>
              Continuer sans compte : tout restera dans ce navigateur
            </button>
          </form>
          )}
        </section>
      ) : (
      <>
      {/* Keyed by step so each question arrives with its own entrance. */}
      <section key={step} className="journey-stage">
        <p className="journey-count">
          <span className="numeric">
            0{step + 1} / 0{STEPS.length}
          </span>
          {STEPS[step]}
        </p>

        {step === 0 && (
          <>
            <h1 className="journey-question">
              Quelle voie
              <br />
              voulez-vous suivre ?
            </h1>
            <p className="journey-hint">Choisissez-en une ou plusieurs. Vous pourrez en changer à tout moment.</p>
            {/* An index, not a wall of cards: the name of each way, and what it is. */}
            <div className="ways" role="group" aria-label="Type de contrat">
              {CONTRACTS.map(({ key, label, note }) => {
                const on = contracts.includes(key);
                return (
                  <button key={key} type="button" aria-pressed={on} className={on ? 'way way-on' : 'way'} onClick={() => toggle(key)}>
                    <span className="way-name">{label}</span>
                    <span className="way-note">{note}</span>
                    <span className="way-state">{on ? 'Choisi' : ''}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="journey-question">Où en êtes-vous ?</h1>
            <p className="journey-hint">
              Pour ne pas vous proposer un poste qui demande cinq ans de métier si vous en avez deux.
            </p>
            <div className="levels" role="group" aria-label="Votre expérience">
              {EXPERIENCE.map(({ key, label, note }) => {
                const on = experience === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    className={on ? 'level level-on' : 'level'}
                    onClick={() => setExperience(on ? '' : key)}
                  >
                    <span className="level-name">{label}</span>
                    <span className="level-note">{note}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="journey-question">Où voulez-vous aller ?</h1>
            <p className="journey-hint">Une ville ou une région. Laissez vide pour ne rien exclure.</p>
            <div className="journey-field">
              <input
                type="text"
                autoFocus
                className="journey-input"
                placeholder="Paris"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
              <div className="choices">
                {PLACES.map((place) => (
                  <button
                    key={place}
                    type="button"
                    className={location.trim().toLowerCase() === place.toLowerCase() ? 'choice choice-on' : 'choice'}
                    onClick={() => setLocation(place)}
                  >
                    {place}
                  </button>
                ))}
              </div>
              <div className="journey-options">
                <label className="checkbox">
                  <input type="checkbox" checked={strict} disabled={!location.trim()} onChange={(event) => setStrict(event.target.checked)} />
                  Uniquement à cet endroit
                </label>
                <div className="segmented" role="group" aria-label="Pays">
                  {[
                    { value: 'FR', label: 'En France' },
                    { value: 'any', label: 'Partout' },
                  ].map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={country === value}
                      className={country === value ? 'segmented-item segmented-item-active' : 'segmented-item'}
                      onClick={() => setCountry(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="journey-question">Vers quoi ?</h1>
            <p className="journey-hint">
              Votre CV dit ce que vous avez fait. Dites ici ce que vous voulez faire. Facultatif.
            </p>
            <div className="journey-field">
              <input
                type="text"
                autoFocus
                maxLength={300}
                className="journey-input"
                placeholder="computer vision, world models…"
                value={wish}
                onChange={(event) => setWish(event.target.value)}
              />
              <div className="choices">
                {SUBJECTS.map((subject) => (
                  <button
                    key={subject}
                    type="button"
                    className={wish.toLowerCase().includes(subject.toLowerCase()) ? 'choice choice-on' : 'choice'}
                    onClick={() =>
                      setWish((current) =>
                        current.toLowerCase().includes(subject.toLowerCase())
                          ? current
                          : [current.trim(), subject].filter(Boolean).join(', '),
                      )
                    }
                  >
                    {subject}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {last && (
          <>
            <h1 className="journey-question">{analysing ? 'Lecture de votre CV…' : 'D’où partez-vous ?'}</h1>
            <p className="journey-hint">
              {analysing
                ? 'Nous lisons votre parcours et cherchons les offres qui lui répondent.'
                : 'Votre CV est lu sur cette machine et gardé pour vous seul.'}
            </p>
            {analysing ? (
              <p className="journey-file">{analysing}</p>
            ) : (
              <div className="journey-cv">
                {/* The whole frame is the target: drop a file on it, or click it. */}
                <button type="button" className="journey-drop" onClick={() => fileInput.current?.click()}>
                  <span className="journey-drop-title">Glissez votre CV ici</span>
                  <span className="journey-drop-note">PDF, DOCX ou TXT · 5 Mo maximum</span>
                  <span className="button journey-next">
                    Choisir un fichier
                    <ArrowIcon className="h-4 w-4" />
                  </span>
                </button>
                {(savedCv || samples.length > 0) && (
                  <div className="starts">
                    <p className="label">Ou partir de</p>
                    <ul>
                      {savedCv && (
                        <li>
                          <button type="button" onClick={() => start(textFile(savedCv.name, savedCv.text))}>
                            <span className="starts-name">{savedCv.name}</span>
                            <span className="starts-note">Votre CV, de la dernière fois</span>
                          </button>
                        </li>
                      )}
                      {samples.map((sample) => (
                        <li key={sample.id}>
                          <button type="button" onClick={() => start(textFile(`exemple-${sample.id}`, sample.text))}>
                            <span className="starts-name">{sample.label}</span>
                            <span className="starts-note">CV d’exemple</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {(error || offline) && !analysing && (
              <p className="alert" role="alert">
                <AlertIcon className="h-4 w-4 shrink-0" />
                {error ?? 'Le service d’analyse est injoignable. Lancez-le avec make dev, puis rechargez la page.'}
              </p>
            )}
          </>
        )}
      </section>

      <footer className="journey-foot">
        {/* Where one is: the names of the questions, and a line that fills. */}
        <div className="journey-progress">
          <ol aria-label="Étapes">
            {STEPS.map((name, index) => (
              <li key={name} className={index === step ? 'stop stop-now' : index < step ? 'stop stop-done' : 'stop'}>
                <button type="button" disabled={index > step || analysing !== null} onClick={() => setStep(index)}>
                  {name}
                </button>
              </li>
            ))}
          </ol>
          <span className="journey-bar" aria-hidden="true">
            <span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </span>
        </div>
        <div className="journey-actions">
          {step > 0 && !analysing && (
            <button type="button" className="ghost-button" onClick={() => setStep(step - 1)}>
              <ArrowLeftIcon className="h-4 w-4" />
              Retour
            </button>
          )}
          {!last && <span className="journey-key">Entrée ↵</span>}
          {!last && (
            <button type="button" className="button journey-next" disabled={step === 0 && contracts.length === 0} onClick={next}>
              {(step === 3 && !wish.trim()) || (step === 1 && !experience) ? 'Passer' : 'Continuer'}
              <ArrowIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      </footer>
      </>
      )}
    </main>
  );
}
