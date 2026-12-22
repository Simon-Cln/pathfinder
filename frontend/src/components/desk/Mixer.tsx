import type { Mix } from '@/lib/scoring';

const FADERS: { key: keyof Mix; label: string; hint: string; needsModels?: boolean }[] = [
  { key: 'meaning', label: 'meaning', hint: 'How close the offer is to your profile in what it describes', needsModels: true },
  { key: 'keywords', label: 'keywords', hint: 'Words your CV shares with the offer' },
  { key: 'skills', label: 'skills', hint: 'Share of the offer’s skills found in your CV' },
  { key: 'domain', label: 'domain', hint: 'Whether the offer belongs to your field' },
  { key: 'reading', label: '2nd read', hint: 'How much the second, closer reading of each offer counts', needsModels: true },
];

interface MixerProps {
  mix: Mix;
  defaults: Mix;
  /** False when the embedding and re-ranking models are off: their faders are hidden. */
  modelsOn: boolean;
  onChange: (mix: Mix) => void;
}

/** Faders that set what counts in a match. The map and the ranking follow as they move. */
export default function Mixer({ mix, defaults, modelsOn, onChange }: MixerProps) {
  const changed = FADERS.some(({ key }) => mix[key] !== defaults[key]);
  return (
    <div className="mixer">
      <div className="faders">
        {FADERS.filter((fader) => modelsOn || !fader.needsModels).map(({ key, label, hint }) => (
          <label key={key} className="fader" title={hint}>
            <span className="fader-value numeric">{mix[key]}</span>
            <span className="fader-slot">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={mix[key]}
                aria-label={`${label}: ${hint}`}
                onChange={(event) => onChange({ ...mix, [key]: Number(event.target.value) })}
                onDoubleClick={() => onChange({ ...mix, [key]: defaults[key] })}
              />
            </span>
            <span className="fader-label">{label}</span>
          </label>
        ))}
      </div>
      <p className="mixer-foot">
        <span>Move a fader: the offers re-rank.</span>
        <button type="button" className="link-button" disabled={!changed} onClick={() => onChange(defaults)}>
          Reset
        </button>
      </p>
    </div>
  );
}
