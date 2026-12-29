'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EnvKey } from '@/lib/people-types';

export interface PendingEntry {
  /** Also used as the saved entry's id, so sending twice cannot add it twice. */
  id: string;
  env_key: EnvKey;
  month_key: string;
  items: string;
  amount: number;
  entry_date: string | null;
  /** The id of its category. */
  type?: string;
  error?: string;
}

const STORAGE_KEY = 'homekart_pending_entries';
const RETRY_MS = 10000;
const SEND_TIMEOUT_MS = 10000;

function read(): PendingEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function postEntry(
  entry: PendingEntry,
  send: (url: string, init?: RequestInit) => Promise<Response> = fetch
): Promise<Response> {
  const { error: _error, ...body } = entry;
  return send('/api/entries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
}

/** Entries added without a connection, kept on this device until they are sent. */
export function usePendingEntries(onSent: () => void) {
  const [pending, setPending] = useState<PendingEntry[]>([]);
  const sendingRef = useRef(false);
  const onSentRef = useRef(onSent);
  useEffect(() => {
    onSentRef.current = onSent;
  });

  // Always start from storage, which another tab may have changed.
  const update = useCallback((change: (list: PendingEntry[]) => PendingEntry[]) => {
    const next = change(read());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setPending(next);
  }, []);

  const flush = useCallback(async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    let sent = 0;
    try {
      for (const entry of read().filter((e) => !e.error)) {
        const res = await postEntry(entry);
        if (res.ok) {
          update((list) => list.filter((e) => e.id !== entry.id));
          sent += 1;
        } else {
          const json = await res.json().catch(() => null);
          // Locked (401/403) or a server problem: keep it and try again later.
          if (res.status !== 400 && res.status !== 409 && json?.code !== 'read_only') continue;
          update((list) =>
            list.map((e) =>
              e.id === entry.id ? { ...e, error: json?.error || 'Could not be saved.' } : e
            )
          );
        }
      }
    } catch {
      // Still offline.
    } finally {
      sendingRef.current = false;
      if (sent > 0) onSentRef.current();
    }
  }, [update]);

  useEffect(() => {
    setPending(read());
    flush();
    const retry = () => {
      if (document.visibilityState === 'visible' && read().length > 0) flush();
    };
    const interval = setInterval(retry, RETRY_MS);
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [flush]);

  const add = useCallback((entry: PendingEntry) => update((list) => [...list, entry]), [update]);
  const discard = useCallback(
    (id: string) => update((list) => list.filter((e) => e.id !== id)),
    [update]
  );

  return { pending, add, discard };
}
