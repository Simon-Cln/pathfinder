/** The mark: a route from one point to another. The word: the name, lower case. */
export default function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`logo ${className}`}>
      <svg viewBox="0 0 98 62" fill="none" aria-hidden="true">
        <path d="M10 52 L34 16 L56 38 L80 10" stroke="currentColor" strokeWidth="5" />
        <circle cx="10" cy="52" r="5.5" fill="currentColor" />
        <circle cx="80" cy="10" r="7.5" className="logo-dot" />
      </svg>
      <span>pathfinder</span>
    </span>
  );
}
