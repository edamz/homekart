'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { load, storageKeys } from '@/lib/shop-storage';
import { SHOP_COLORS } from '@/lib/themes';

const REFRESH_MS = 15000;
const MAX_SHOWN = 8;

interface Shopping {
  lists: Array<{ id: string; name: string }>;
  items: Array<{ id: string; text: string; list: string; ticked: boolean }>;
}

/** What is still to buy, to tick off from beside the entries on a PC. */
export default function ToBuyCard({
  envKey,
  refreshCount,
  apiFetch,
  onOpen,
}: {
  /** Whose lists. Give the card a matching `key`, so switching starts afresh. */
  envKey: string;
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Goes to the To Buy tab. */
  onOpen: () => void;
}) {
  const [data, setData] = useState<Shopping | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Ticks on their way, by item. */
  const [sending, setSending] = useState<Record<string, boolean>>({});
  /** Ticked here, so they stay in place to be unticked. */
  const [touched, setTouched] = useState<string[]>([]);
  /** Goes up with each tick, so an older answer can't undo it. */
  const changesRef = useRef(0);

  const show = useCallback(
    (next: Shopping) => {
      // Changes made in the To Buy tab without a connection are sent from there.
      const keys = storageKeys(envKey);
      const removed = load<string>(keys.removed);
      const ticks = new Map(load<[string, boolean]>(keys.pendingTicks));
      setData({
        lists: next.lists,
        items: next.items
          .filter((item) => !removed.includes(item.id))
          .map((item) => ({ ...item, ticked: ticks.get(item.id) ?? item.ticked })),
      });
    },
    [envKey]
  );

  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      const changes = changesRef.current;
      try {
        const res = await apiFetch(`/api/shopping?env=${encodeURIComponent(envKey)}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const json = await res.json();
        if (res.ok && !controller.signal.aborted && changes === changesRef.current) show(json);
      } catch {
        // Tried again soon.
      }
    };
    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [apiFetch, envKey, refreshCount, show]);

  const tick = async (id: string, on: boolean) => {
    changesRef.current += 1;
    const change = changesRef.current;
    setTouched((ids) => [...ids, id]);
    setSending((all) => ({ ...all, [id]: on }));
    setError(null);
    let problem: string | null = null;
    try {
      const res = await apiFetch('/api/shopping', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env_key: envKey, ticks: [[id, on]] }),
      });
      const json = await res.json();
      if (!res.ok) problem = json.error || 'Could not save that.';
      else if (change === changesRef.current) show(json);
    } catch {
      problem = 'No connection, so that was not ticked.';
    }
    setError(problem);
    setSending(({ [id]: _, ...others }) => others);
    if (!problem) {
      setData(
        (now) =>
          now && {
            ...now,
            items: now.items.map((item) => (item.id === id ? { ...item, ticked: on } : item)),
          }
      );
    }
  };

  if (!data) return null;
  const items = data.items.map((item) => ({ ...item, ticked: sending[item.id] ?? item.ticked }));
  const left = items.filter((item) => !item.ticked).length;
  const listed = items.filter((item) => !item.ticked || touched.includes(item.id));
  const shown = listed.slice(0, MAX_SHOWN);

  return (
    <section aria-label="To Buy" className="rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-900">To Buy</h2>
        <span className="text-xs text-ui-500">{left} left</span>
      </div>
      {shown.length === 0 && <p className="mt-1 text-xs text-ui-500">Nothing to buy.</p>}
      <ul className="mt-1 divide-y divide-ui-100">
        {shown.map((item) => {
          const list = data.lists.find((other) => other.id === item.list);
          return (
            <li key={item.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={item.ticked}
                disabled={item.id in sending}
                onClick={() => tick(item.id, !item.ticked)}
                className="flex w-full items-center gap-2.5 py-2 text-left text-sm"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    item.ticked ? `${SHOP_COLORS.btnPrimary} border-transparent` : 'border-ui-300'
                  }`}
                >
                  {item.ticked && <Check className="h-3.5 w-3.5" />}
                </span>
                <span
                  className={`min-w-0 flex-1 break-words ${
                    item.ticked ? 'text-ui-400 line-through' : 'text-ui-800'
                  }`}
                >
                  {item.text}
                </span>
                {list && list.id !== 'main' && (
                  <span className="shrink-0 text-[11px] text-ui-500">{list.name}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={onOpen}
        className={`mt-1 py-1 text-xs font-semibold ${SHOP_COLORS.activeText}`}
      >
        Open To Buy{listed.length > shown.length && ` (${listed.length - shown.length} more)`}
      </button>
    </section>
  );
}
