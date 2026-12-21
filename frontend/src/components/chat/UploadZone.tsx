'use client';

import { useRef, useState } from 'react';
import { DocumentIcon, UploadIcon } from '@/components/icons';
import { ACCEPTED_EXTENSIONS, type SampleCv } from '@/lib/api';

interface UploadZoneProps {
  onFile: (file: File) => void;
  disabled?: boolean;
  /** Synthetic CVs offered as one-click examples. */
  samples?: SampleCv[];
}

export default function UploadZone({ onFile, disabled = false, samples = [] }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className={`upload-zone ${dragging ? 'upload-zone-active' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file && !disabled) onFile(file);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        accept={ACCEPTED_EXTENSIONS.join(',')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
      <span className="upload-icon">
        <UploadIcon className="h-5 w-5" />
      </span>
      <p className="text-sm font-medium">Drop your CV here</p>
      <button
        type="button"
        className="upload-button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        Select your CV
      </button>
      <p className="text-xs text-[--text-tertiary]">PDF, DOCX or TXT · 5 MB max · processed in memory, never stored</p>
      {samples.length > 0 && (
        <div className="sample-chips">
          <span className="text-xs text-[--text-tertiary]">No CV at hand? Try a sample:</span>
          {samples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="chip-button"
              disabled={disabled}
              onClick={() => onFile(new File([sample.text], `sample-${sample.id}.txt`, { type: 'text/plain' }))}
            >
              <DocumentIcon className="h-3.5 w-3.5" />
              {sample.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
