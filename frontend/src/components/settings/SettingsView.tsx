'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { CheckIcon } from '@/components/icons';
import type { ServiceHealth } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { Profile, UserSettings } from '@/lib/types';

interface SettingsViewProps {
  settings: UserSettings;
  onSave: (settings: UserSettings) => void;
  profile: Profile | null;
  health: ServiceHealth | null | undefined;
}

export default function SettingsView({ settings, onSave, profile, health }: SettingsViewProps) {
  const [draft, setDraft] = useState(settings);
  const [saved, setSaved] = useState(false);

  // Settings are read from localStorage after hydration: refresh the form when they arrive.
  useEffect(() => setDraft(settings), [settings]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 2500);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({ name: draft.name.trim(), email: draft.email.trim(), location: draft.location.trim() });
    setSaved(true);
  };

  const field = (key: keyof UserSettings) => ({
    value: draft[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, [key]: event.target.value }),
  });

  return (
    <div>
      <h1 className="heading-1 mb-8">Settings</h1>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <form className="card space-y-4" onSubmit={submit}>
          <h2 className="heading-3 mb-2">Profile Settings</h2>
          <div>
            <label className="field-label" htmlFor="settings-name">
              Full Name
            </label>
            <input id="settings-name" type="text" className="input" placeholder="Enter your name" autoComplete="name" {...field('name')} />
            <p className="field-hint">Signs your cover letters. Leave empty to use the name found in your CV.</p>
          </div>
          <div>
            <label className="field-label" htmlFor="settings-email">
              Email
            </label>
            <input id="settings-email" type="email" className="input" placeholder="Enter your email" autoComplete="email" {...field('email')} />
            <p className="field-hint">Added to the header of your cover letters.</p>
          </div>
          <div>
            <label className="field-label" htmlFor="settings-location">
              Preferred Location
            </label>
            <input id="settings-location" type="text" className="input" placeholder="e.g. Paris" {...field('location')} />
            <p className="field-hint">Offers in this city get a small boost at your next analysis.</p>
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="button">
              Save Changes
            </button>
            <span className="text-sm text-[--success]" role="status">
              {saved && 'Saved in this browser'}
            </span>
          </div>
        </form>

        <div className="card">
          <h2 className="heading-3 mb-2">Profile Strength</h2>
          {profile ? (
            <>
              <p className="body mb-4">
                Your CV covers {profile.checklist.filter((item) => item.done).length} of {profile.checklist.length} items
                recruiters look for ({profile.completeness}%).
              </p>
              <ul className="space-y-2">
                {profile.checklist.map((item) => (
                  <li key={item.key} className={item.done ? 'check-item check-item-done' : 'check-item'}>
                    <span className="check-mark" aria-hidden="true">
                      {item.done && <CheckIcon className="h-3 w-3" />}
                    </span>
                    {item.label}
                    <span className="sr-only">{item.done ? ' (found)' : ' (missing)'}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="body">Upload a CV from the dashboard to see which sections are present and which are missing.</p>
          )}
        </div>

        <div className="card xl:col-span-2">
          <h2 className="heading-3 mb-2">Offer sources</h2>
          {!health ? (
            <p className="body">{health === null ? 'The analysis service is offline.' : 'Checking…'}</p>
          ) : (
            <>
              <p className="body mb-4">
                {health.offers.live
                  ? `${health.offers.count} offers fetched live, last updated ${timeAgo(health.offers.updated_at)}.`
                  : `${health.offers.count} offers from the demo catalogue shipped with the project. They are examples, not current postings.`}
              </p>
              <ul className="mb-4 flex flex-wrap gap-2">
                {Object.entries(health.offers.sources).map(([name, count]) => (
                  <li key={name} className="pill">
                    {name} · {count}
                  </li>
                ))}
                {Object.keys(health.offers.errors).map((name) => (
                  <li key={name} className="pill pill-danger">
                    {name} · unreachable
                  </li>
                ))}
              </ul>
              <p className="field-hint">
                Live sources are switched on in <code>backend/.env</code>: France Travail
                (<code>PATHFINDER_FRANCE_TRAVAIL_CLIENT_ID</code> / <code>_CLIENT_SECRET</code>) and Adzuna
                (<code>PATHFINDER_ADZUNA_APP_ID</code> / <code>_APP_KEY</code>) need a free key; Arbeitnow needs none
                (<code>PATHFINDER_OFFER_SOURCES=arbeitnow</code>). Ranking uses
                {health.semantic_loaded ? ' multilingual embeddings' : ' keywords only'}
                {health.reranker_loaded ? ' and a re-ranking model' : ''}, all running locally.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
