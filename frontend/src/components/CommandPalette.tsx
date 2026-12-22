'use client';

import { type ReactNode, useMemo, useState } from 'react';
import Dialog from '@/components/Dialog';
import { SearchIcon } from '@/components/icons';
import { fold } from '@/lib/format';

export interface Command {
  id: string;
  label: string;
  group: string;
  icon?: ReactNode;
  /** Keyboard shortcut shown on the right, e.g. "L". */
  hint?: string;
  run: () => void;
}

interface CommandPaletteProps {
  commands: Command[];
  onClose: () => void;
}

export default function CommandPalette({ commands, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return commands.filter((command) => {
      const haystack = fold(`${command.group} ${command.label}`);
      return words.every((word) => haystack.includes(word));
    });
  }, [commands, query]);
  const current = Math.min(active, Math.max(0, results.length - 1));

  const run = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };

  return (
    <Dialog label="Menu des commandes" onClose={onClose} variant="palette">
      <div className="palette-input">
        <SearchIcon className="h-4 w-4" />
        <input
          data-autofocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={results[current] ? `command-${results[current].id}` : undefined}
          placeholder="Tapez une commande…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((current + 1) % Math.max(1, results.length));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((current - 1 + results.length) % Math.max(1, results.length));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              run(results[current]);
            }
          }}
        />
        <kbd>échap</kbd>
      </div>
      <ul id="palette-results" role="listbox" className="palette-results">
        {results.length === 0 && <li className="palette-empty">Aucune commande ne correspond à « {query} ».</li>}
        {results.map((command, index) => (
          <li key={command.id} role="presentation">
            {(index === 0 || results[index - 1].group !== command.group) && (
              <p className="palette-group">{command.group}</p>
            )}
            <button
              id={`command-${command.id}`}
              type="button"
              role="option"
              aria-selected={index === current}
              tabIndex={-1}
              className={index === current ? 'palette-item palette-item-active' : 'palette-item'}
              onMouseMove={() => setActive(index)}
              onClick={() => run(command)}
            >
              {command.icon}
              <span>{command.label}</span>
              {command.hint && <kbd>{command.hint}</kbd>}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
