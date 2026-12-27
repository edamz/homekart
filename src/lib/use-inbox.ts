import { useCallback, useEffect, useRef, useState } from 'react';
import type { InboxData } from '@/lib/inbox-types';

type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

/** The signed-in person's inbox, and how much of it is new. */
export function useInbox(personId: string | null, refreshCount: number, apiFetch: ApiFetch) {
  const [data, setData] = useState<(InboxData & { of: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  /** Up to when it was seen here, before the server knows. */
  const [seen, setSeen] = useState('');
  const personRef = useRef(personId);
  personRef.current = personId;

  const load = useCallback(async (): Promise<InboxData | null> => {
    if (!personId) return null;
    try {
      const res = await apiFetch('/api/inbox', { cache: 'no-store' });
      if (!res.ok) throw new Error('Loading failed');
      const next: InboxData = await res.json();
      // Someone else may have signed in meanwhile.
      if (personRef.current !== personId) return null;
      setData({ ...next, of: personId });
      setFailed(false);
      return next;
    } catch {
      setFailed(true);
      return null;
    }
  }, [apiFetch, personId]);

  useEffect(() => {
    setSeen('');
  }, [personId]);

  useEffect(() => {
    load();
    const refresh = () => {
      if (document.visibilityState === 'visible') load();
    };
    // A notification that arrives while the app is open is in the inbox too.
    const onMessage = (event: MessageEvent) => {
      if (event.data?.arrived) load();
    };
    document.addEventListener('visibilitychange', refresh);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, [load, refreshCount]);

  /** Loads the latest, and marks it as seen. The dots stay until it is opened again. */
  const open = useCallback(async () => {
    const latest = await load();
    if (!latest) return;
    setSeen(latest.now);
    try {
      await apiFetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ until: latest.now }),
      });
    } catch {
      // They only show as new once more.
    }
  }, [apiFetch, load]);

  const shown = data?.of === personId ? data : null;
  const newCount = shown
    ? [...shown.needs, ...shown.messages].filter((item) => item.isNew && item.at > seen).length
    : 0;
  return { data: shown, failed, newCount, open };
}
