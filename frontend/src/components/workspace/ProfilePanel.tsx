import { CheckIcon, DocumentIcon } from '@/components/icons';
import { initials, percent } from '@/lib/format';
import type { Analysis, Domain } from '@/lib/types';

const DOMAINS: Domain[] = ['Data', 'Cyber', 'Software', 'Other'];
const MODEL_LABELS: Record<string, string> = {
  lexical: 'Mots-clés',
  transformer: 'Transformer maison',
  embedding: 'Embeddings',
};

interface ProfilePanelProps {
  analysis: Analysis;
  onShowText: () => void;
}

function topDomain(scores: Record<Domain, number>): [Domain, number] {
  return DOMAINS.map((name) => [name, scores[name] ?? 0] as [Domain, number]).sort((a, b) => b[1] - a[1])[0];
}

export default function ProfilePanel({ analysis, onShowText }: ProfilePanelProps) {
  const { profile, domain } = analysis;
  const done = profile.checklist.filter((item) => item.done).length;

  return (
    <aside className="pane profile-pane" aria-label="Votre profil">
      <div className="profile-head">
        <span className="avatar" aria-hidden="true">
          {initials(profile.name) || <DocumentIcon className="h-4 w-4" />}
        </span>
        <div className="min-w-0">
          <h2 className="truncate">{profile.name || 'Votre CV'}</h2>
          <p className="truncate">{profile.headline || profile.education || analysis.file_name}</p>
        </div>
      </div>

      <section>
        <p className="section-label">Domaine</p>
        <p className="profile-domain">
          {domain.domain}
          <span className="numeric">{percent(domain.confidence)} %</span>
        </p>
        <ul className="votes">
          {Object.entries(domain.models).map(([name, scores]) => {
            const [vote, share] = topDomain(scores);
            return (
              <li key={name} className={vote === domain.domain ? 'vote' : 'vote vote-dissent'}>
                <span>{MODEL_LABELS[name] ?? name}</span>
                <span className="bar-track">
                  <span className="bar-value" style={{ width: `${percent(share)}%` }} />
                </span>
                <span className="vote-result">
                  {vote} <span className="numeric">{percent(share)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <p className="section-label">
          Compétences <span className="numeric">{profile.skills.length}</span>
        </p>
        {profile.skills.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {profile.skills.map((skill) => (
              <li key={skill} className="tag">
                {skill}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Aucune compétence connue n’a été reconnue. Ajoutez une rubrique « Compétences » qui liste vos outils et vos langages.</p>
        )}
      </section>

      <section>
        <p className="section-label">
          Vérifications du CV{' '}
          <span className="numeric">
            {done}/{profile.checklist.length}
          </span>
        </p>
        <ul className="checklist">
          {profile.checklist.map((item) => (
            <li key={item.key} className={item.done ? 'check check-done' : 'check'}>
              <span className="check-mark" aria-hidden="true">
                {item.done && <CheckIcon className="h-2.5 w-2.5" />}
              </span>
              {item.label}
              <span className="sr-only">{item.done ? ' (présent)' : ' (absent)'}</span>
            </li>
          ))}
        </ul>
      </section>

      <footer className="profile-foot">
        <button type="button" className="link-button" onClick={onShowText}>
          <DocumentIcon className="h-3.5 w-3.5" />
          Texte lu dans {analysis.file_name}
        </button>
        <p className="trace">
          <span>{analysis.cv_text.length.toLocaleString('fr-FR')} caractères</span>
          {analysis.offers_ranked > 0 && <span>{analysis.offers_ranked} offres évaluées</span>}
          <span>{analysis.processing_ms} ms</span>
        </p>
      </footer>
    </aside>
  );
}
