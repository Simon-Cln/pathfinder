import CvPreview from '@/components/CvPreview';
import MatchCard from '@/components/matches/MatchCard';
import { percent } from '@/lib/format';
import type { Analysis, Domain, Match } from '@/lib/types';

const DOMAIN_ORDER: Domain[] = ['Data', 'Cyber', 'Software', 'Other'];
const MAX_SKILLS = 14;

interface AnalysisSummaryProps {
  analysis: Analysis;
  busy: boolean;
  onGenerateLetter: (match: Match) => void;
  onUploadAnother: () => void;
}

export default function AnalysisSummary({ analysis, busy, onGenerateLetter, onUploadAnother }: AnalysisSummaryProps) {
  const { domain, profile, matches } = analysis;
  const hiddenSkills = Math.max(0, profile.skills.length - MAX_SKILLS);

  return (
    <section className="results-summary" aria-label="CV analysis">
      <div className="results-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="results-title">What I read in your CV</h3>
        <span className="pill pill-accent">
          {domain.domain} · {percent(domain.confidence)}% confidence
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <CvPreview fileName={analysis.file_name} candidateName={profile.name} cvText={analysis.cv_text} />
          <dl className="domain-bars" aria-label="Domain scores">
            {DOMAIN_ORDER.map((name) => (
              <div key={name} className={name === domain.domain ? 'domain-bar domain-bar-active' : 'domain-bar'}>
                <dt>{name}</dt>
                <div className="breakdown-track">
                  <div className="breakdown-value" style={{ width: `${percent(domain.scores[name] ?? 0)}%` }} />
                </div>
                <dd>{percent(domain.scores[name] ?? 0)}%</dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <p className="match-section-label">
            {profile.skills.length} skill{profile.skills.length === 1 ? '' : 's'} detected
          </p>
          {profile.skills.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {profile.skills.slice(0, MAX_SKILLS).map((skill) => (
                <li key={skill} className="skill skill-neutral">
                  {skill}
                </li>
              ))}
              {hiddenSkills > 0 && <li className="skill skill-missing">+{hiddenSkills} more</li>}
            </ul>
          ) : (
            <p className="text-sm text-[--text-secondary]">
              No known skill was recognised. Add a “Skills” section listing your tools and languages.
            </p>
          )}
        </div>
      </div>

      </div>

      <p className="trace" aria-label="What was done">
        <span>Read {analysis.cv_text.length.toLocaleString('en')} characters</span>
        <span>{profile.skills.length} skills found</span>
        <span>
          {domain.domain} profile at {percent(domain.confidence)}% ({Object.keys(domain.models).length} models voting)
        </span>
        {analysis.offers_ranked > 0 && <span>{analysis.offers_ranked} offers ranked</span>}
        <span>{analysis.processing_ms} ms</span>
      </p>

      {matches.length > 0 ? (
        <div className="space-y-4">
          <p className="match-section-label">
            Top {matches.length} internships · ranked on content, skills coverage and domain fit
          </p>
          {matches.map((match) => (
            <MatchCard key={match.id} match={match} busy={busy} onGenerateLetter={onGenerateLetter} />
          ))}
        </div>
      ) : (
        <p className="notice">{analysis.message}</p>
      )}

      <div className="flex justify-end">
        <button type="button" className="upload-button" onClick={onUploadAnother}>
          Analyse another CV
        </button>
      </div>
    </section>
  );
}
