'use client';

import { type PointerEvent, type ReactNode, useRef } from 'react';
import { CloseIcon } from '@/components/icons';

interface WindowProps {
  title: string;
  /** Short status shown after the title, e.g. a count. */
  meta?: ReactNode;
  x: number;
  y: number;
  width: number;
  /** CSS max-height; by default the window may reach the bottom of the desk. */
  maxHeight?: string;
  zIndex: number;
  onMove: (x: number, y: number) => void;
  onFocus: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** A panel that floats over the map: dragged by its title bar, raised when touched. */
export default function Window({ title, meta, x, y, width, maxHeight, zIndex, onMove, onFocus, onClose, children }: WindowProps) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const start = (event: PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    drag.current = { dx: event.clientX - x, dy: event.clientY - y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const during = (event: PointerEvent<HTMLElement>) => {
    if (drag.current) onMove(event.clientX - drag.current.dx, event.clientY - drag.current.dy);
  };
  const end = () => {
    drag.current = null;
  };

  return (
    <section
      className="window"
      style={{ left: x, top: y, width, zIndex, maxHeight }}
      aria-label={title}
      onPointerDownCapture={onFocus}
    >
      <header className="window-bar" onPointerDown={start} onPointerMove={during} onPointerUp={end} onPointerCancel={end}>
        <span className="window-grip" aria-hidden="true" />
        <h2>{title}</h2>
        {meta && <span className="window-meta">{meta}</span>}
        <button type="button" className="icon-button icon-button-small" aria-label={`Close ${title}`} onClick={onClose}>
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </header>
      <div className="window-body">{children}</div>
    </section>
  );
}
