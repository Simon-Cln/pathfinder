'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { CloseIcon, DocumentIcon } from '@/components/icons';

interface CvPreviewProps {
  fileName: string;
  candidateName: string;
  cvText: string;
}

export default function CvPreview({ fileName, candidateName, cvText }: CvPreviewProps) {
  const [open, setOpen] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const paragraphs = cvText.split(/\n+/).filter((line) => line.trim());

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button type="button" className="cv-thumbnail" onClick={() => setOpen(true)}>
        <span className="cv-thumbnail-icon">
          <DocumentIcon className="h-5 w-5" />
        </span>
        <span className="min-w-0 text-left">
          <span className="block truncate text-[--text-primary]">{candidateName || fileName}</span>
          <span className="block truncate text-xs text-[--text-tertiary]">
            {candidateName ? `${fileName} · ` : ''}View the extracted text
          </span>
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="modal-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Text extracted from ${fileName}`}
              className="modal"
              initial={{ opacity: 0, scale: 0.97, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 16 }}
              transition={{ duration: 0.2 }}
            >
              <header className="modal-header">
                <div className="min-w-0">
                  <h3 className="heading-3 mb-0 truncate">{candidateName || 'Your CV'}</h3>
                  <p className="caption truncate">{fileName} · text as read by PathFinder</p>
                </div>
                <button
                  ref={closeButton}
                  type="button"
                  className="icon-button"
                  aria-label="Close"
                  onClick={() => setOpen(false)}
                >
                  <CloseIcon className="h-5 w-5" />
                </button>
              </header>
              <div className="modal-body">
                {paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
