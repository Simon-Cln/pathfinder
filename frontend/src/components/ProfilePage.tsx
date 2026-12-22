'use client';

import { type FormEvent, useEffect, useState } from 'react';
import ContractPicker from '@/components/ContractPicker';
import { ArrowLeftIcon, CheckIcon, CloseIcon } from '@/components/icons';
import { EXPERIENCE } from '@/lib/shortlist';
import type { Analysis, ProfileEdits, UserSettings } from '@/lib/types';

interface ProfilePageProps {
  /** The last analysis, when a CV has been read in this visit. */
  analysis: Analysis | null;
  savedCv: { name: string; text: string } | null;
  edits: ProfileEdits;
  settings: UserSettings;
  request: string;
  /** True while the offers are being ranked again. */
  busy: boolean;
  onSave: (edits: ProfileEdits, settings: UserSettings, request: string) => void;
  onAnalyseSaved: () => void;
  onChooseFile: () => void;
  onForgetCv: () => void;
  onBack: () => void;
}

/**
 * The person's profile: what was read from their CV, corrected by them, and what they are
 * looking for. What is typed here wins over what the CV says, at every analysis.
 */
export default function ProfilePage({
  analysis,
  savedCv,
  edits,
  settings,
  request,
  busy,
  onSave,
  onAnalyseSaved,
  onChooseFile,
  onForgetCv,
  onBack,
}: ProfilePageProps) {
  const read = analysis?.profile ?? null;
  const [draft, setDraft] = useState(edits);
  const [search, setSearch] = useState(settings);
  const [wish, setWish] = useState(request);
  const [skill, setSkill] = useState('');

  // Another device's copy, or a new analysis, may change what is stored while the page is open.
  useEffect(() => setDraft(edits), [edits]);
  useEffect(() => setSearch(settings), [settings]);
  useEffect(() => setWish(request), [request]);

  // The skills as they will be used: read from the CV, minus removed, plus added.
  const removed = new Set(draft.removeSkills.map((item) => item.toLowerCase()));
  const fromCv = (read?.skills ?? []).filter((item) => !draft.addSkills.some((added) => added.toLowerCase() === item.toLowerCase()));
  const changed =
    JSON.stringify(draft) !== JSON.stringify(edits) || JSON.stringify(search) !== JSON.stringify(settings) || wish.trim() !== request;

  const addSkill = (event: FormEvent) => {
    event.preventDefault();
    const label = skill.trim();
    if (!label) return;
    setSkill('');
    if (draft.addSkills.some((item) => item.toLowerCase() === label.toLowerCase())) return;
    setDraft({
      ...draft,
      addSkills: [...draft.addSkills, label],
      removeSkills: draft.removeSkills.filter((item) => item.toLowerCase() !== label.toLowerCase()),
    });
  };
  const field = (key: 'name' | 'headline' | 'education', label: string, hint: string) => (
    <div>
      <label className="field-label" htmlFor={`profile-${key}`}>
        {label}
      </label>
      <input
        id={`profile-${key}`}
        type="text"
        className="input"
        maxLength={200}
        placeholder={read?.[key] || hint}
        value={draft[key]}
        onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
      />
      {read?.[key] && !draft[key] && <p className="field-hint">Lu dans votre CV : {read[key]}</p>}
    </div>
  );

  return (
    <main className="profile-page">
      <header className="profile-page-head">
        <button type="button" className="ghost-button" onClick={onBack}>
          <ArrowLeftIcon className="h-4 w-4" />
          Retour
        </button>
        <h1 className="headline">Votre profil</h1>
        <p className="band-note">
          Ce que l’outil a lu dans votre CV, corrigé par vous, et ce que vous cherchez. Ce que vous écrivez ici prime
          sur le CV à chaque analyse.
        </p>
      </header>

      <div className="profile-grid">
        <section className="profile-card">
          <p className="section-label">Votre CV</p>
          {savedCv ? (
            <>
              <p className="detail-lead">{savedCv.name}</p>
              <p className="field-hint">Son texte est gardé dans ce navigateur, pour ne pas avoir à le redéposer.</p>
              <div className="flex flex-wrap gap-2">
                {!analysis && (
                  <button type="button" className="button" disabled={busy} onClick={onAnalyseSaved}>
                    Analyser ce CV
                  </button>
                )}
                <button type="button" className="ghost-button" onClick={onChooseFile}>
                  Remplacer
                </button>
                <button type="button" className="ghost-button" onClick={onForgetCv}>
                  Oublier
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="muted">Aucun CV pour l’instant. Déposez-en un pour remplir cette page.</p>
              <button type="button" className="button self-start" onClick={onChooseFile}>
                Choisir un fichier
              </button>
            </>
          )}
          {read && (
            <ul className="checklist">
              {read.checklist.map((item) => (
                <li key={item.key} className={item.done ? 'check check-done' : 'check'}>
                  <span className="check-mark">{item.done && <CheckIcon className="h-2.5 w-2.5" />}</span>
                  {item.label}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="profile-card">
          <p className="section-label">Qui vous êtes</p>
          {field('name', 'Nom', 'Votre nom')}
          {field('headline', 'Titre', 'Par exemple : Consultant Data & IA')}
          {field('education', 'Diplôme', 'Par exemple : Master Data & IA')}
          <p className="field-hint">Laissez vide pour garder ce qui est lu dans le CV.</p>
        </section>

        <section className="profile-card profile-card-wide">
          <p className="section-label">
            Vos compétences <span className="numeric">{fromCv.filter((item) => !removed.has(item.toLowerCase())).length + draft.addSkills.length}</span>
          </p>
          {fromCv.length + draft.addSkills.length === 0 && (
            <p className="muted">Analysez un CV pour voir les compétences qui y sont lues, ou ajoutez les vôtres.</p>
          )}
          <ul className="flex flex-wrap gap-1.5">
            {fromCv.map((item) => {
              const off = removed.has(item.toLowerCase());
              return (
                <li key={item}>
                  <button
                    type="button"
                    className={off ? 'skill skill-off' : 'skill'}
                    title={off ? 'Retirée : cliquez pour la remettre' : 'Lue dans votre CV : cliquez pour la retirer'}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        removeSkills: off ? draft.removeSkills.filter((r) => r.toLowerCase() !== item.toLowerCase()) : [...draft.removeSkills, item],
                      })
                    }
                  >
                    {item}
                    {!off && <CloseIcon className="h-3 w-3" />}
                  </button>
                </li>
              );
            })}
            {draft.addSkills.map((item) => (
              <li key={item}>
                <button
                  type="button"
                  className="skill skill-added"
                  title="Ajoutée par vous : cliquez pour la retirer"
                  onClick={() => setDraft({ ...draft, addSkills: draft.addSkills.filter((added) => added !== item) })}
                >
                  {item}
                  <CloseIcon className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
          <form className="flex gap-2" onSubmit={addSkill}>
            <input
              type="text"
              className="input"
              maxLength={60}
              placeholder="Ajouter une compétence que votre CV ne dit pas, par exemple LLM"
              value={skill}
              onChange={(event) => setSkill(event.target.value)}
            />
            <button type="submit" className="ghost-button" disabled={!skill.trim()}>
              Ajouter
            </button>
          </form>
          <p className="field-hint">
            Une compétence ajoutée compte comme si elle était dans le CV. N’ajoutez que ce que vous savez vraiment
            faire : elle sera aussi citée dans vos lettres.
          </p>
        </section>

        <section className="profile-card profile-card-wide">
          <p className="section-label">Ce que vous cherchez</p>
          <div>
            <p className="field-label">Type de contrat</p>
            <ContractPicker value={search.contracts} onChange={(contracts) => setSearch({ ...search, contracts })} />
          </div>
          <div>
            <p className="field-label">Votre expérience</p>
            <div className="choices" role="group" aria-label="Votre expérience">
              {EXPERIENCE.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={search.experience === key}
                  className={search.experience === key ? 'choice choice-on' : 'choice'}
                  onClick={() => setSearch({ ...search, experience: search.experience === key ? '' : key })}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="field-hint">Les postes qui demandent nettement plus d’expérience ne sont pas proposés.</p>
          </div>
          <div className="profile-row">
            <div>
              <label className="field-label" htmlFor="profile-location">
                Ville ou région
              </label>
              <input
                id="profile-location"
                type="text"
                className="input"
                placeholder="Par exemple Paris"
                value={search.location}
                onChange={(event) => setSearch({ ...search, location: event.target.value })}
              />
              <label className="checkbox mt-2">
                <input
                  type="checkbox"
                  checked={search.strictLocation}
                  disabled={!search.location.trim()}
                  onChange={(event) => setSearch({ ...search, strictLocation: event.target.checked })}
                />
                Uniquement à cet endroit
              </label>
            </div>
            <div>
              <p className="field-label">Pays</p>
              <div className="segmented" role="group">
                {[
                  { value: 'FR', label: 'France' },
                  { value: 'any', label: 'Partout' },
                ].map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={search.country === value}
                    className={search.country === value ? 'segmented-item segmented-item-active' : 'segmented-item'}
                    onClick={() => setSearch({ ...search, country: value })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="profile-request">
              Plutôt quel sujet ?
            </label>
            <input
              id="profile-request"
              type="text"
              className="input"
              maxLength={300}
              placeholder="Par exemple : computer vision, world models"
              value={wish}
              onChange={(event) => setWish(event.target.value)}
            />
            <p className="field-hint">Oriente le classement sans remplacer votre CV.</p>
          </div>
        </section>
      </div>

      <footer className="profile-page-foot">
        <span className="muted">
          {busy ? 'Classement en cours…' : changed ? 'Des modifications ne sont pas enregistrées.' : 'Tout est enregistré.'}
        </span>
        <button
          type="button"
          className="button"
          disabled={!changed || busy || search.contracts.length === 0}
          onClick={() => onSave(draft, { ...search, location: search.location.trim(), onboarded: true }, wish.trim())}
        >
          Enregistrer{analysis ? ' et reclasser' : ''}
        </button>
      </footer>
    </main>
  );
}
