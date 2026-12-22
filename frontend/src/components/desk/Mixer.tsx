import type { Mix } from '@/lib/scoring';

const FADERS: { key: keyof Mix; label: string; hint: string; needsModels?: boolean; needsRequest?: boolean }[] = [
  { key: 'request', label: 'demande', hint: 'Proximité de l’offre avec ce que vous avez demandé', needsRequest: true },
  { key: 'meaning', label: 'sens', hint: 'Proximité de l’offre avec votre profil, par ce qu’elle décrit', needsModels: true },
  { key: 'keywords', label: 'mots-clés', hint: 'Mots que votre CV partage avec l’offre' },
  { key: 'skills', label: 'compétences', hint: 'Part des compétences de l’offre présentes dans votre CV' },
  { key: 'domain', label: 'domaine', hint: 'Appartenance de l’offre à votre domaine' },
  { key: 'reading', label: '2ᵉ lecture', hint: 'Poids de la seconde lecture, plus attentive, de chaque offre', needsModels: true },
];

interface MixerProps {
  mix: Mix;
  defaults: Mix;
  /** False when the embedding and re-ranking models are off: their faders are hidden. */
  modelsOn: boolean;
  /** True when the user asked for something: the request fader is then shown. */
  requestOn: boolean;
  onChange: (mix: Mix) => void;
}

/** Faders that set what counts in a match. The map and the ranking follow as they move. */
export default function Mixer({ mix, defaults, modelsOn, requestOn, onChange }: MixerProps) {
  const changed = FADERS.some(({ key }) => mix[key] !== defaults[key]);
  return (
    <div className="mixer">
      <div className="faders">
        {FADERS.filter((fader) => (modelsOn || !fader.needsModels) && (requestOn || !fader.needsRequest)).map(({ key, label, hint }) => (
          <label key={key} className="fader" title={hint}>
            <span className="fader-value numeric">{mix[key]}</span>
            <span className="fader-slot">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={mix[key]}
                aria-label={`${label} : ${hint}`}
                onChange={(event) => onChange({ ...mix, [key]: Number(event.target.value) })}
                onDoubleClick={() => onChange({ ...mix, [key]: defaults[key] })}
              />
            </span>
            <span className="fader-label">{label}</span>
          </label>
        ))}
      </div>
      <p className="mixer-foot">
        <span>Bougez un curseur : les offres se reclassent.</span>
        <button type="button" className="link-button" disabled={!changed} onClick={() => onChange(defaults)}>
          Réinitialiser
        </button>
      </p>
    </div>
  );
}
