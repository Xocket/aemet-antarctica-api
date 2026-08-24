/** Cache/status banner above results (traceability of every response). */

import type { Meta } from "../types/api";

interface StatusBannerProps {
  meta: Meta;
}

export function StatusBanner({ meta }: StatusBannerProps) {
  const fetchedAt = meta.cache?.fetched_at_utc;
  return (
    <div className="status-banner" data-testid="status-banner">
      <span>
        <strong>{meta.count}</strong> rows · {meta.aggregation} aggregation
      </span>
      <span>
        cache:{" "}
        <strong data-testid="cache-state">{meta.cache?.hit ? "HIT" : "MISS"}</strong>
        {fetchedAt ? ` (fetched ${fetchedAt.slice(0, 19)}Z)` : null}
      </span>
      <span>
        output tz: {meta.output_timezone} · input tz: {meta.input_timezone}
      </span>
      {meta.malformed_source_records > 0 ? (
        <span className="warning">
          ⚠ {meta.malformed_source_records} malformed source records skipped
        </span>
      ) : null}
    </div>
  );
}
