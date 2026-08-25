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
  if (seconds < 1) return "< 1s remaining";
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
  const elapsedSec = progress.elapsed_ms / 1000;
  const elapsed =
    progress.elapsed_ms >= 1000
      ? `${elapsedSec.toFixed(1)}s`
      : `${progress.elapsed_ms}ms`;

  const recPerSec =
    elapsedSec > 0.2 && recordsSoFar > 0
      ? Math.round(recordsSoFar / elapsedSec)
      : null;

  return (
    <div className="query-progress-rail" data-testid="query-progress-bar" role="status" aria-live="polite">
      <div className="progress-meta-row font-tabular">
        <div className="progress-status-group">
          <span className="progress-pulse-beacon" />
          <span className="progress-days">
            Streaming Day <strong>{progress.days_done}</strong> of <strong>{progress.days_total}</strong>
          </span>
          <span className="progress-percent-badge">{percent}%</span>
        </div>

        <div className="progress-telemetry-chips">
          <span className="progress-chip">
            📦 <strong>{recordsSoFar.toLocaleString("en-GB")}</strong> records
          </span>
          {recPerSec ? (
            <span className="progress-chip">
              ⚡ <strong>{recPerSec.toLocaleString("en-GB")}</strong>/s
            </span>
          ) : null}
          <span className="progress-chip">
            ⏱ <strong>{elapsed}</strong>
          </span>
          {eta ? (
            <span className="progress-chip eta-chip">
              ⏳ <strong>{eta}</strong>
            </span>
          ) : null}
          {progress.cache_hit ? (
            <span className="progress-chip cache-chip">💾 Cached</span>
          ) : null}
        </div>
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
