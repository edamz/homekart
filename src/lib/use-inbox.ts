import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InboxData, InboxItem } from '@/lib/inbox-types';

type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

/** The signed-in person's inbox, and how much of it is new. */
export function useInbox(personId: string | null, refreshCount: number, apiFetch: ApiFetch) {
  const [data, setData] = useState<(InboxData & { of: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  /** What was read here, before the server's answer has it. */
  const [read, setRead] = useState<string[]>([]);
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
    setRead([]);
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

  /** Marks these as read at once, and puts them back if it could not be saved. */
  const mark = useCallback(
    async (items: InboxItem[], body: { read: string[] } | { until: string }) => {
      const marks = items.filter(({ isNew }) => isNew).flatMap((item) => item.marks);
      if (marks.length === 0) return;
      setRead((before) => [...before, ...marks]);
      try {
        const res = await apiFetch('/api/inbox', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error('Saving failed');
      } catch {
        setRead((before) => before.filter((one) => !marks.includes(one)));
        setFailed(true);
      }
    },
    [apiFetch]
  );

  const shown = useMemo(() => {
    if (!data || data.of !== personId) return null;
    const known = new Set(read);
    const withRead = (item: InboxItem) =>
      item.isNew && item.marks.every((one) => known.has(one)) ? { ...item, isNew: false } : item;
    return { ...data, needs: data.needs.map(withRead), messages: data.messages.map(withRead) };
  }, [data, personId, read]);
  const all = shown ? [...shown.needs, ...shown.messages] : [];
  return {
    data: shown,
    failed,
    newCount: all.filter(({ isNew }) => isNew).length,
    /** Loads the latest. */
    open: load,
    readOne: (item: InboxItem) => mark([item], { read: item.marks }),
    readAll: () => shown && mark(all, { until: shown.now }),
  };
}
