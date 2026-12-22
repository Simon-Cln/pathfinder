'use client';

import { type FormEvent, useState } from 'react';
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
    <Dialog label="Settings" onClose={onClose}>
      <header className="dialog-header">
        <h2>Settings</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <CloseIcon className="h-4 w-4" />
        </button>
      </header>
      <div className="dialog-body">
        <form id="settings-form" className="space-y-4" onSubmit={submit}>
          <p className="section-label">You</p>
          <div>
            <label className="field-label" htmlFor="settings-name">
              Full name
            </label>
            <input id="settings-name" data-autofocus type="text" className="input" autoComplete="name" {...field('name')} />
            <p className="field-hint">Signs your cover letters. Empty: the name found in your CV.</p>
          </div>
          <div>
            <label className="field-label" htmlFor="settings-email">
              Email
            </label>
            <input id="settings-email" type="email" className="input" autoComplete="email" {...field('email')} />
            <p className="field-hint">Added to the header of your cover letters.</p>
          </div>

          <p className="section-label pt-3">What you are looking for</p>
          <fieldset>
            <legend className="field-label">Contract</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <label className="checkbox">
                <input type="checkbox" checked={draft.internships} onChange={(event) => setDraft({ ...draft, internships: event.target.checked })} />
                Internships
              </label>
              <label className="checkbox">
                <input type="checkbox" checked={draft.apprenticeships} onChange={(event) => setDraft({ ...draft, apprenticeships: event.target.checked })} />
                Apprenticeships (alternance)
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend className="field-label">Country</legend>
            <div className="segmented" role="group">
              {[
                { value: 'FR', label: 'France only' },
                { value: 'any', label: 'Anywhere' },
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
              City or area
            </label>
            <input id="settings-location" type="text" className="input" placeholder="e.g. Paris" {...field('location')} />
            <label className="checkbox mt-2">
              <input
                type="checkbox"
                checked={draft.strictLocation}
                disabled={!draft.location.trim()}
                onChange={(event) => setDraft({ ...draft, strictLocation: event.target.checked })}
              />
              Only offers there
            </label>
            <p className="field-hint">
              “Paris” covers the whole of Île-de-France. Unticked, offers there only get a small boost. These apply at
              your next analysis and are stored in this browser only.
            </p>
          </div>
        </form>

        <div className="space-y-3">
          <p className="section-label">Offer sources</p>
          {!health ? (
            <p className="field-hint">{health === null ? 'The analysis service is offline.' : 'Checking…'}</p>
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
                    {name} · unreachable
                  </li>
                ))}
              </ul>
              <p className="field-hint">
                {health.offers.live
                  ? `Fetched live, last updated ${timeAgo(health.offers.updated_at)}.`
                  : 'Demo catalogue shipped with the project: examples, not current postings.'}{' '}
                Live sources are switched on in <code>backend/.env</code>: France Travail and Adzuna need a free key;
                company career pages and Arbeitnow need none. Ranking runs locally on{' '}
                {health.semantic_loaded ? 'multilingual embeddings' : 'keywords only'}
                {health.reranker_loaded ? ' and a re-ranking model' : ''}.
              </p>
            </>
          )}
        </div>
      </div>
      <footer className="dialog-footer">
        <button type="button" className="ghost-button" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" form="settings-form" className="button">
          Save
        </button>
      </footer>
    </Dialog>
  );
}
