/** Server-state hooks (TanStack Query). */

import { useQuery } from "@tanstack/react-query";

import { fetchObservations, fetchStations } from "../api/client";
import type { QueryFilters } from "../types/api";

export function useStations() {
  return useQuery({
    queryKey: ["stations"],
    queryFn: fetchStations,
    staleTime: 5 * 60_000,
  });
}

/** Queries are explicit (no auto-fetch) — enabled only when armed. */
export function useObservations(filters: QueryFilters, enabled: boolean) {
  return useQuery({
    queryKey: ["observations", filters],
    queryFn: () => fetchObservations(filters),
    enabled,
    staleTime: 60_000,
  });
}
