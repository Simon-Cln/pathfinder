import { CONTRACTS } from '@/lib/shortlist';

interface ContractPickerProps {
  value: string[];
  onChange: (next: string[]) => void;
}

/** Kinds of contract as toggles; several can be on. */
export default function ContractPicker({ value, onChange }: ContractPickerProps) {
  return (
    <div className="choices" role="group" aria-label="Type de contrat">
      {CONTRACTS.map(({ key, label }) => {
        const on = value.includes(key);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            className={on ? 'choice choice-on' : 'choice'}
            onClick={() => onChange(on ? value.filter((item) => item !== key) : [...value, key])}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
