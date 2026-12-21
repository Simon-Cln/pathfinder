export default function AnalysisProgress({ label }: { label: string }) {
  return (
    <div className="progress-indicator" role="status">
      <span className="progress-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>{label}…</span>
    </div>
  );
}
