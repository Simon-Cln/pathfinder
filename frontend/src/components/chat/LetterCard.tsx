'use client';

import { useEffect, useState } from 'react';
import Typewriter from '@/components/chat/Typewriter';
import { CheckIcon, CopyIcon, DownloadIcon } from '@/components/icons';
import { slugify } from '@/lib/format';

interface LetterCardProps {
  title: string;
  company: string;
  letter: string;
  typed: boolean;
  onTyped: () => void;
}

export default function LetterCard({ title, company, letter, typed, onTyped }: LetterCardProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
    } catch {
      // Clipboard unavailable (permissions, insecure context): the text stays selectable.
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([letter], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `cover-letter-${slugify(company || title)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="letter-card" aria-label={`Cover letter for ${title}`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="heading-3 mb-0">Cover letter template</h3>
          <p className="caption truncate">
            {title} · {company} · generated from your CV, review before sending
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="upload-button" onClick={copy}>
            {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
            <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button type="button" className="upload-button" onClick={download}>
            <DownloadIcon className="h-4 w-4" />
            Download
          </button>
        </div>
      </header>
      <div className="letter-body">
        <Typewriter text={letter} speed={400} instant={typed} onDone={onTyped} />
      </div>
    </section>
  );
}
