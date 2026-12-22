import { CheckIcon, CloseIcon } from '@/components/icons';
import { percent, scoreLevel } from '@/lib/format';
import type { Breakdown, Reason } from '@/lib/types';

// Full class names, so Tailwind keeps them in the generated CSS.
const LEVEL_CLASS = { high: 'score-high', medium: 'score-medium', low: 'score-low' } as const;
const SIZE_CLASS = { large: 'score-ring-large', medium: '', small: 'score-ring-small' } as const;
const TONE_CLASS = { positive: 'reason-positive', negative: 'reason-negative', neutral: 'reason-neutral' } as const;

interface ScoreRingProps {
  score: number;
  size?: keyof typeof SIZE_CLASS;
  /** Accessible name; defaults to "NN% match". */
  label?: string;
}

export function ScoreRing({ score, size = 'medium', label }: ScoreRingProps) {
  const value = percent(score);
  return (
    <div
      className={`score-ring ${SIZE_CLASS[size]} ${LEVEL_CLASS[scoreLevel(score)]}`}
      role="img"
      aria-label={label ?? `${value} % de correspondance`}
    >
      <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <circle className="score-ring-track" cx="20" cy="20" r="17" strokeWidth="3" />
        <circle
          className="score-ring-value"
          cx="20"
          cy="20"
          r="17"
          strokeWidth="3"
          pathLength={100}
          strokeDasharray={100}
          strokeDashoffset={100 - value}
        />
      </svg>
      <span className="score-ring-label">{value}</span>
    </div>
  );
}

export function ReasonItem({ reason }: { reason: Reason }) {
  const tone = reason.tone in TONE_CLASS ? reason.tone : 'neutral';
  return (
    <li className={`reason ${TONE_CLASS[tone]}`}>
      <span className="reason-mark" aria-hidden="true">
        {tone === 'positive' && <CheckIcon className="h-3 w-3" />}
        {tone === 'negative' && <CloseIcon className="h-3 w-3" />}
      </span>
      <span>
        <span className="sr-only">{tone === 'positive' ? 'Pour : ' : tone === 'negative' ? 'Contre : ' : 'Note : '}</span>
        {reason.text}
      </span>
    </li>
  );
}

/** The three questions a student asks about an offer; a part the pipeline could not judge is left out. */
export function subScores(breakdown: Breakdown): { label: string; value: number }[] {
  const parts: { label: string; value: number | null }[] = [
    { label: 'Profil', value: breakdown.semantic ?? breakdown.text },
    { label: 'Compétences', value: breakdown.skills },
    { label: 'Domaine', value: breakdown.domain },
  ];
  return parts.flatMap((part) => (part.value === null ? [] : [{ label: part.label, value: part.value }]));
}

const SIGNALS: { key: keyof Breakdown; label: string; hint: string }[] = [
  { key: 'request', label: 'Votre demande', hint: 'Proximité de l’offre avec ce que vous avez demandé' },
  { key: 'text', label: 'Mots-clés', hint: 'Mots que votre CV partage avec l’offre' },
  { key: 'semantic', label: 'Sens', hint: 'Proximité de sens entre votre profil et l’offre, quels que soient les mots ou la langue' },
  { key: 'skills', label: 'Compétences', hint: 'Part des compétences de l’offre présentes dans votre CV' },
  { key: 'domain', label: 'Domaine', hint: 'Adéquation de l’offre avec votre domaine' },
  { key: 'rerank', label: 'Seconde lecture', hint: 'Un second modèle a lu votre profil et cette offre ensemble' },
];

/** Every raw signal behind a score, as labelled bars. Signals that could not be computed are left out. */
export function SignalBars({ breakdown }: { breakdown: Breakdown }) {
  return (
    <dl className="signals">
      {SIGNALS.flatMap(({ key, label, hint }) => {
        const value = breakdown[key];
        if (value === null || value === undefined) return [];
        return [
          <div key={key} className="signal">
            <dt>
              {label}
              <span>{hint}</span>
            </dt>
            <dd>
              <span className="bar-track">
                <span className="bar-value" style={{ width: `${percent(value)}%` }} />
              </span>
              <span className="numeric">{percent(value)}</span>
            </dd>
          </div>,
        ];
      })}
    </dl>
  );
}
