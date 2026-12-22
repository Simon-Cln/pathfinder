'use client';

import { type FormEvent, useState } from 'react';
import ContractPicker from '@/components/ContractPicker';
import Dialog from '@/components/Dialog';
import { CloseIcon } from '@/components/icons';
import type { ServiceHealth } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { UserSettings } from '@/lib/types';

interface SettingsDialogProps {
  settings: UserSettings;
  health: ServiceHealth | null | undefined;
  onSave: (settings: UserSettings) => void;
  onClose: () => void;
}

export default function SettingsDialog({ settings, health, onSave, onClose }: SettingsDialogProps) {
  const [draft, setDraft] = useState(settings);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({ ...draft, name: draft.name.trim(), email: draft.email.trim(), location: draft.location.trim() });
    onClose();
  };
  const field = (key: 'name' | 'email' | 'location') => ({
    value: draft[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, [key]: event.target.value }),
  });

  return (
    <Dialog label="Réglages" onClose={onClose}>
      <header className="dialog-header">
        <h2>Réglages</h2>
        <button type="button" className="icon-button" aria-label="Fermer" onClick={onClose}>
          <CloseIcon className="h-4 w-4" />
        </button>
      </header>
      <div className="dialog-body">
        <form id="settings-form" className="space-y-4" onSubmit={submit}>
          <p className="section-label">Vous</p>
          <div>
            <label className="field-label" htmlFor="settings-name">
              Nom complet
            </label>
            <input id="settings-name" data-autofocus type="text" className="input" autoComplete="name" {...field('name')} />
            <p className="field-hint">Signe vos lettres de motivation. Vide : le nom trouvé dans votre CV.</p>
          </div>
          <div>
            <label className="field-label" htmlFor="settings-email">
              E-mail
            </label>
            <input id="settings-email" type="email" className="input" autoComplete="email" {...field('email')} />
            <p className="field-hint">Ajouté à l’en-tête de vos lettres de motivation.</p>
          </div>

          <p className="section-label pt-3">Ce que vous cherchez</p>
          <fieldset>
            <legend className="field-label">Type de contrat</legend>
            <ContractPicker value={draft.contracts} onChange={(contracts) => setDraft({ ...draft, contracts })} />
          </fieldset>
          <fieldset>
            <legend className="field-label">Pays</legend>
            <div className="segmented" role="group">
              {[
                { value: 'FR', label: 'France' },
                { value: 'any', label: 'Partout' },
              ].map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={draft.country === value}
                  className={draft.country === value ? 'segmented-item segmented-item-active' : 'segmented-item'}
                  onClick={() => setDraft({ ...draft, country: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="field-label" htmlFor="settings-location">
              Ville ou région
            </label>
            <input id="settings-location" type="text" className="input" placeholder="Par exemple Paris" {...field('location')} />
            <label className="checkbox mt-2">
              <input
                type="checkbox"
                checked={draft.strictLocation}
                disabled={!draft.location.trim()}
                onChange={(event) => setDraft({ ...draft, strictLocation: event.target.checked })}
              />
              Uniquement à cet endroit
            </label>
            <p className="field-hint">
              « Paris » couvre toute l’Île-de-France. Case décochée, les offres à cet endroit reçoivent seulement un
              léger bonus. Ces choix s’appliquent à la prochaine analyse et sont gardés dans ce navigateur, et dans votre compte si vous êtes connecté.
            </p>
          </div>
        </form>

        <div className="space-y-3">
          <p className="section-label">Sources d’offres</p>
          {!health ? (
            <p className="field-hint">{health === null ? 'Le service d’analyse est hors ligne.' : 'Vérification…'}</p>
          ) : (
            <>
              <ul className="flex flex-wrap gap-2">
                {Object.entries(health.offers.sources).map(([name, count]) => (
                  <li key={name} className="tag">
                    {name} · <span className="numeric">{count}</span>
                  </li>
                ))}
                {Object.keys(health.offers.errors).map((name) => (
                  <li key={name} className="tag tag-danger">
                    {name} · injoignable
                  </li>
                ))}
              </ul>
              <p className="field-hint">
                {health.offers.live
                  ? `Récupérées en direct, dernière mise à jour ${timeAgo(health.offers.updated_at)}.`
                  : 'Catalogue de démonstration fourni avec le projet : des exemples, pas des offres en cours.'}{' '}
                Les sources en direct s’activent dans <code>backend/.env</code> : France Travail et Adzuna demandent
                une clé gratuite ; les pages carrières des entreprises et Arbeitnow n’en demandent pas. Le classement
                tourne en local, avec{' '}
                {health.semantic_loaded ? 'des embeddings multilingues' : 'les mots-clés seulement'}
                {health.reranker_loaded ? ' et un modèle de reclassement' : ''}.
              </p>
            </>
          )}
        </div>
      </div>
      <footer className="dialog-footer">
        <button type="button" className="ghost-button" onClick={onClose}>
          Annuler
        </button>
        <button type="submit" form="settings-form" className="button">
          Enregistrer
        </button>
      </footer>
    </Dialog>
  );
}
