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
    onSave({ name: draft.name.trim(), email: draft.email.trim(), location: draft.location.trim() });
    onClose();
  };
  const field = (key: keyof UserSettings) => ({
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
          <div>
            <label className="field-label" htmlFor="settings-location">
              Preferred city
            </label>
            <input id="settings-location" type="text" className="input" placeholder="e.g. Paris" {...field('location')} />
            <p className="field-hint">Offers there get a small boost at your next analysis. Stored in this browser only.</p>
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
                Live sources are switched on in <code>backend/.env</code>: France Travail and Adzuna need a free key,
                Arbeitnow needs none. Ranking runs locally on{' '}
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
