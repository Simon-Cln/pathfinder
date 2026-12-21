'use client';

import { useRef, useState } from 'react';
import { UploadIcon } from '@/components/icons';
import { ACCEPTED_EXTENSIONS } from '@/lib/api';

interface UploadZoneProps {
  onFile: (file: File) => void;
  disabled?: boolean;
}

export default function UploadZone({ onFile, disabled = false }: UploadZoneProps) {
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
      <UploadIcon className="h-6 w-6 text-[--accent]" />
      <p className="text-sm text-[--text-primary]">Drop your CV here, or</p>
      <button
        type="button"
        className="upload-button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        Select your CV
      </button>
      <p className="text-xs text-[--text-tertiary]">PDF, DOCX or TXT · 5 MB max · processed in memory, never stored</p>
    </div>
  );
}
