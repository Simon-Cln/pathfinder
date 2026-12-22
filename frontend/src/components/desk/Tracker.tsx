import { CloseIcon, ExternalLinkIcon } from '@/components/icons';
import { STATUSES } from '@/lib/shortlist';
import { timeAgo } from '@/lib/format';
import type { Application, ApplicationStatus, Tracking } from '@/lib/types';

interface TrackerProps {
  applications: Record<string, Application>;
  /** Ids of the offers of the current analysis: those can be opened on the desk. */
  available: Set<string>;
  onStatus: Tracking['onStatus'];
  onSelect: (id: string) => void;
}

/** The applications being followed, by stage. The list lives in the browser, not on a server. */
export default function Tracker({ applications, available, onStatus, onSelect }: TrackerProps) {
  const all = Object.values(applications);
  if (all.length === 0) {
    return (
      <div className="tracker tracker-empty">
        <p className="detail-lead">Rien de suivi pour l’instant.</p>
        <p className="muted">
          Ouvrez une offre, allez dans Préparer et marquez-la « À envoyer ». Elle reste ici, avec son étape.
        </p>
      </div>
    );
  }
  return (
    <div className="tracker">
      {STATUSES.map(({ key, label }) => {
        const group = all
          .filter((application) => application.status === key)
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
        if (group.length === 0) return null;
        return (
          <section key={key}>
            <p className="section-label">
              {label} <span className="numeric">{group.length}</span>
            </p>
            <ul>
              {group.map((application) => (
                <li key={application.id} className="tracker-row">
                  <div className="min-w-0 flex-1">
                    {available.has(application.id) ? (
                      <button type="button" className="tracker-title" onClick={() => onSelect(application.id)}>
                        {application.title}
                      </button>
                    ) : (
                      <span className="tracker-title">{application.title}</span>
                    )}
                    <span className="tracker-meta">
                      {[application.company, timeAgo(application.updated_at)].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  <select
                    className="tracker-status"
                    aria-label={`Étape de la candidature : ${application.company || application.title}`}
                    value={application.status}
                    onChange={(event) => onStatus(application, event.target.value as ApplicationStatus)}
                  >
                    {STATUSES.map((status) => (
                      <option key={status.key} value={status.key}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                  {application.url && (
                    <a
                      className="icon-button icon-button-small"
                      href={application.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Ouvrir l’annonce"
                      title="Ouvrir l’annonce"
                    >
                      <ExternalLinkIcon className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    className="icon-button icon-button-small"
                    aria-label="Ne plus suivre cette candidature"
                    title="Ne plus suivre"
                    onClick={() => onStatus(application, null)}
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
