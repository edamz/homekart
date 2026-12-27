import { useCallback, useEffect, useState } from 'react';
import { isWaiting, type MyPart } from '@/lib/home-part';

const LATER_KEY = 'homekart_part_later';

const readLater = (): string | null => {
  try {
    return localStorage.getItem(LATER_KEY);
  } catch {
    return null;
  }
};

/** The signed-in person's own part of the home budget, and whether to show it now. */
export function useMyPart(
  open: boolean,
  refreshCount: number,
  today: string,
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>
) {
  const [parts, setParts] = useState<MyPart[]>([]);
  /** The month asked for by a notification or in Settings, even once it is answered. */
  const [asked, setAsked] = useState<string | null>(null);
  /** The card put off, and on which day. It comes back the next. */
  const [later, setLater] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/home/part', { cache: 'no-store' });
      if (res.ok) setParts((await res.json()).parts);
    } catch {
      // It is shown the next time there is a connection.
    }
  }, [apiFetch]);

  useEffect(() => {
    if (!open) return;
    setLater(readLater());
    load();
    const refresh = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [open, load, refreshCount, asked]);

  const shown =
    parts.find((part) => part.month === asked) ??
    parts.find((part) => isWaiting(part) && later !== `${part.at}:${today}`) ??
    null;

  const close = () => {
    setAsked(null);
    if (!shown) return;
    const value = `${shown.at}:${today}`;
    setLater(value);
    try {
      localStorage.setItem(LATER_KEY, value);
    } catch {
      // It only comes back sooner.
    }
  };

  /** Resolves to what went wrong, if anything did. */
  const answer = async (): Promise<string | null> => {
    if (!shown) return null;
    try {
      const res = await apiFetch('/api/home/part', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: shown.month, at: shown.at }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        await load();
        return json?.error || 'Could not save. Try again.';
      }
    } catch {
      return 'Could not save. Check your connection.';
    }
    close();
    await load();
    return null;
  };

  return {
    shown: open ? shown : null,
    latest: open ? (parts[0] ?? null) : null,
    ask: setAsked,
    close,
    answer,
  };
}
