/**
 * Full-width reading-progress bar shown while a streaming query runs.
 * Sits between the analysis toolbar and the results surface; communicates
 * days fetched / total, rolling ETA and records accumulated so far.
 */

import type { StreamProgress } from "../api/client";

interface QueryProgressBarProps {
  progress: StreamProgress | null;
  recordsSoFar: number;
}

function formatEta(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 60) return `~${Math.ceil(seconds)}s remaining`;
  const minutes = Math.round(seconds / 60);
  return `~${minutes} min remaining`;
}

export function QueryProgressBar({ progress, recordsSoFar }: QueryProgressBarProps) {
  if (!progress) return null;

  const percent =
    progress.days_total > 0
      ? Math.min(100, Math.round((progress.days_done / progress.days_total) * 100))
      : 0;
  const eta = formatEta(progress.eta_seconds);
  const elapsed =
    progress.elapsed_ms >= 1000
      ? `${(progress.elapsed_ms / 1000).toFixed(1)}s elapsed`
      : `${progress.elapsed_ms}ms elapsed`;

  return (
    <div className="query-progress-rail" data-testid="query-progress-bar" role="status" aria-live="polite">
      <div className="progress-meta-row font-tabular">
        <span className="progress-days">
          Querying day <strong>{progress.days_done}</strong> of {progress.days_total}
          <span className="progress-percent"> · {percent}%</span>
        </span>
        <span className="progress-secondary">
          {recordsSoFar.toLocaleString("en-GB")} records
          {progress.cache_hit ? " · cached" : ""} · {elapsed}
          {eta ? ` · ${eta}` : ""}
        </span>
      </div>
      <div className="progress-track">
        <div
          className="progress-fill"
          style={{ width: `${Math.max(2, percent)}%` }}
        >
          <span className="progress-shimmer" />
        </div>
      </div>
    </div>
  );
}
