import { useCallback, useEffect, useState } from 'react';
import type { TripsData } from '@/lib/trip-types';

/** Sends a change, and resolves to what went wrong, if anything did. */
export type SendTrip = (body: Record<string, unknown>) => Promise<string | null>;

export type Trips = ReturnType<typeof useTrips>;

/** The short-term budgets of the person signed in. */
export function useTrips(
  open: boolean,
  refreshCount: number,
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>
) {
  const [data, setData] = useState<TripsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/trips', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
      setError(null);
    } catch {
      setError('Could not load short-term budgets. Check your connection.');
    }
  }, [apiFetch]);
  useEffect(() => {
    if (open) load();
  }, [open, load, refreshCount]);

  const send: SendTrip = async (body) => {
    try {
      const res = await apiFetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) return json?.error || 'Could not save. Try again.';
    } catch {
      return 'Could not save. Check your connection and try again.';
    }
    await load();
    return null;
  };

  return { data, error, load, send };
}
