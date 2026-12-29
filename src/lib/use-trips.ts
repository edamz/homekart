import { useCallback, useEffect, useRef, useState } from 'react';
import { TRIP_CATEGORIES } from '@/lib/categories';
import type { EnvKey } from '@/lib/people-types';
import type { TripsData } from '@/lib/trip-types';

/** Sends a change, and resolves to what went wrong, if anything did. */
export type SendTrip = (body: Record<string, unknown>) => Promise<string | null>;

export type Trips = ReturnType<typeof useTrips>;

/** Spending added without a connection. */
export interface PendingSpending {
  /** Also the saved item's id, so sending twice cannot add it twice. */
  id: string;
  trip_id: string;
  /** Who added it. It waits while someone else is signed in. */
  by: EnvKey;
  /** What to show until it is sent. */
  items: string;
  amount: number;
  body: Record<string, unknown>;
  error?: string;
}

/** The last budgets seen, kept on the device so they open without a connection. */
interface SavedTrips {
  me: EnvKey;
  can_record: boolean;
  data: TripsData;
}

const SAVED_KEY = 'homekart_trips';
const PENDING_KEY = 'homekart_pending_trips';
const RETRY_MS = 10000;
const SEND_TIMEOUT_MS = 10000;
const OFFLINE = 'Could not save. Check your connection and try again.';

function read<T>(key: string, isValid: (value: any) => boolean): T | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return isValid(value) ? value : null;
  } catch {
    return null;
  }
}
function readSaved(): SavedTrips | null {
  const saved = read<SavedTrips>(SAVED_KEY, (value) => Array.isArray(value?.data?.trips));
  if (!saved) return null;
  // One kept by an earlier version has no money put in.
  const trips = saved.data.trips.map((trip) => ({
    ...trip,
    put_in: trip.put_in ?? {},
    money: trip.money ?? [],
    returns: trip.returns ?? [],
    bin: trip.bin ?? [],
    categories: trip.categories ?? TRIP_CATEGORIES,
  }));
  return { ...saved, data: { ...saved.data, trips } };
}
const readPending = () => read<PendingSpending[]>(PENDING_KEY, Array.isArray) ?? [];

/** Deletes the budgets kept on this device. Spending still to be sent stays. */
export function forgetTrips() {
  try {
    localStorage.removeItem(SAVED_KEY);
  } catch {
    // Ignore storage errors
  }
}

/** The short-term budgets of the person signed in, or without a connection, who was last. */
export function useTrips(
  me: { id: EnvKey; can_record: boolean } | null,
  refreshCount: number,
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>
) {
  const [saved, setSaved] = useState<SavedTrips | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Whether loading was tried, so a budget that isn't there really is gone. */
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pending, setPending] = useState<PendingSpending[]>([]);
  const sendingRef = useRef(false);
  const myId = me?.id ?? null;
  const canRecord = me?.can_record ?? false;

  useEffect(() => {
    setSaved(readSaved());
    setPending(readPending());
  }, []);

  const load = useCallback(async () => {
    if (!myId) return;
    try {
      const res = await apiFetch('/api/trips', { cache: 'no-store' });
      const json = await res.json();
      if (res.status === 403) {
        forgetTrips();
        setSaved(null);
      }
      if (!res.ok) throw new Error(json.error);
      const next = { me: myId, can_record: canRecord, data: json };
      setSaved(next);
      setError(null);
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        // Never leave an older copy behind if this one doesn't fit.
        forgetTrips();
      }
    } catch {
      setError('Could not load short-term budgets. Check your connection.');
    } finally {
      setHasLoaded(true);
    }
  }, [apiFetch, myId, canRecord]);
  useEffect(() => {
    load();
  }, [load, refreshCount]);

  const post = useCallback(
    (body: Record<string, unknown>) =>
      apiFetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      }),
    [apiFetch]
  );

  // Always start from storage, which another tab may have changed.
  const update = useCallback((change: (list: PendingSpending[]) => PendingSpending[]) => {
    const next = change(readPending());
    localStorage.setItem(PENDING_KEY, JSON.stringify(next));
    setPending(next);
  }, []);

  const flush = useCallback(async () => {
    if (!myId || sendingRef.current) return;
    sendingRef.current = true;
    let sent = 0;
    try {
      for (const item of readPending().filter((other) => other.by === myId && !other.error)) {
        const res = await post(item.body);
        if (res.ok) {
          update((list) => list.filter((other) => other.id !== item.id));
          sent += 1;
          continue;
        }
        // Signed out or a server problem: keep it and try again later.
        if (res.status !== 400 && res.status !== 404) continue;
        const json = await res.json().catch(() => null);
        const problem = json?.error || 'Could not be saved.';
        update((list) =>
          list.map((other) => (other.id === item.id ? { ...other, error: problem } : other))
        );
      }
    } catch {
      // Still offline.
    } finally {
      sendingRef.current = false;
      if (sent > 0) load();
    }
  }, [myId, post, update, load]);

  useEffect(() => {
    flush();
    const retry = () => {
      if (document.visibilityState === 'visible' && readPending().length > 0) flush();
    };
    // One may have been shared with them since.
    const reopened = () => {
      if (document.visibilityState !== 'visible') return;
      load();
      retry();
    };
    const interval = setInterval(retry, RETRY_MS);
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', reopened);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', reopened);
    };
  }, [flush, load]);

  const send: SendTrip = async (body) => {
    try {
      const res = await post(body);
      const json = await res.json().catch(() => null);
      if (!res.ok) return json?.error || 'Could not save. Try again.';
    } catch {
      return OFFLINE;
    }
    await load();
    return null;
  };

  const usable = saved && (!myId || saved.me === myId) ? saved : null;
  /** Adds spending, or keeps it on the device until there is a connection. */
  const add = async (
    tripId: string,
    itemId: string,
    shown: { items: string; amount: number },
    details: Record<string, unknown>
  ): Promise<string | null> => {
    const by = myId ?? usable?.me;
    if (!by) return OFFLINE;
    const body = { by, ...details, action: 'add_item', id: tripId, item_id: itemId };
    const problem = myId ? await send(body) : OFFLINE;
    if (problem !== OFFLINE) return problem;
    try {
      update((list) => [
        ...list.filter((other) => other.id !== itemId),
        { id: itemId, trip_id: tripId, by, ...shown, body },
      ]);
      return null;
    } catch {
      return OFFLINE;
    }
  };
  const discard = (id: string) => update((list) => list.filter((other) => other.id !== id));

  return {
    data: usable?.data ?? null,
    myId: myId ?? usable?.me ?? null,
    canRecord: me ? canRecord : (usable?.can_record ?? false),
    error,
    hasLoaded,
    load,
    send,
    add,
    pending,
    discard,
  };
}
