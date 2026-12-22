import Contours from '@/components/home/Contours';

/**
 * Shown while a returning person's space is being prepared: the mark draws itself, and
 * nothing else asks for attention. It lasts a second or two.
 */
export default function Opening() {
  return (
    <main className="opening" role="status" aria-label="Ouverture de votre espace">
      <Contours />
      <div className="opening-mark">
        <svg viewBox="0 0 98 62" fill="none" aria-hidden="true">
          <path className="opening-route" d="M10 52 L34 16 L56 38 L80 10" pathLength="1" />
          <circle className="opening-start" cx="10" cy="52" r="5.5" />
          <circle className="opening-end" cx="80" cy="10" r="7.5" />
        </svg>
        <p className="opening-word">pathfinder</p>
        <p className="opening-note">Ouverture de votre espace</p>
      </div>
    </main>
  );
}
