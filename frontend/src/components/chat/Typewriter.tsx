'use client';

import { useEffect, useRef, useState } from 'react';

interface TypewriterProps {
  text: string;
  /** Characters revealed per second. */
  speed?: number;
  /** Render the whole text at once (already typed, or reduced motion). */
  instant?: boolean;
  onDone?: () => void;
  className?: string;
}

/**
 * Reveals text progressively. The full text is laid out invisibly underneath, so the bubble
 * has its final size from the first frame and nothing shifts while typing.
 */
export default function Typewriter({ text, speed = 60, instant = false, onDone, className }: TypewriterProps) {
  const [count, setCount] = useState(instant ? text.length : 0);
  const onDoneRef = useRef(onDone);
  const finished = useRef(instant);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (finished.current) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = () => {
      finished.current = true;
      setCount(text.length);
      onDoneRef.current?.();
    };
    if (reduceMotion) {
      finish();
      return;
    }
    // Progress follows the clock, not the tick count: browsers slow timers down in background
    // tabs, and the text must have caught up when the user comes back.
    const started = performance.now();
    const timer = window.setInterval(() => {
      const shown = Math.min(text.length, Math.ceil(((performance.now() - started) / 1000) * speed));
      setCount(shown);
      if (shown >= text.length) {
        window.clearInterval(timer);
        finish();
      }
    }, 1000 / 30);
    return () => window.clearInterval(timer);
  }, [text, speed]);

  const done = count >= text.length;
  return (
    <span className={`typewriter ${className ?? ''}`}>
      <span aria-hidden="true" className="typewriter-ghost">
        {text}
      </span>
      <span className="typewriter-text" aria-hidden={!done}>
        {text.slice(0, count)}
        {!done && <span className="typewriter-caret" />}
      </span>
      {!done && <span className="sr-only">{text}</span>}
    </span>
  );
}
