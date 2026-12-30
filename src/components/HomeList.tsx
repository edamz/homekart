'use client';

import { figure, round } from '@/lib/money';
import React, { useCallback, useEffect, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { getMaldivesDateKey } from '@/lib/supabase';
import { DOTS } from '@/lib/themes';
import type { HomeListItem, PersonColor } from '@/lib/people-types';

const REFRESH_MS = 30000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The filter for paid bills, next to one for each person. */
const BILLS = 'bills';

function formatDay(dateKey: string, withWeekday = true): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-GB', {
    ...(withWeekday ? { weekday: 'short' } : {}),
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function dayHeading(dateKey: string): string {
  if (dateKey === getMaldivesDateKey()) return 'Today';
  if (dateKey === getMaldivesDateKey(new Date(Date.now() - DAY_MS))) return 'Yesterday';
  return formatDay(dateKey);
}

const sumOf = (items: HomeListItem[]) => round(items.reduce((sum, item) => sum + item.amount, 0));

interface HomeListData {
  month: string;
  /** Null where nothing is left out. */
  since: string | null;
  people: Array<{ id: string; name: string; color: PersonColor }>;
  items: HomeListItem[];
}

interface HomeListProps {
  /** A separate budget. Left out for the home budget. */
  budgetId?: string;
  monthKey: string;
  /** Goes up when the refresh button is tapped. */
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

/** What everyone in the home budget recorded, in one list. */
export default function HomeList({ budgetId, monthKey, refreshCount, apiFetch }: HomeListProps) {
  const [data, setData] = useState<HomeListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** A person's id, or BILLS. Null shows everything. */
  const [filter, setFilter] = useState<string | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const of = budgetId ? `&list=${encodeURIComponent(budgetId)}` : '';
        const res = await apiFetch(`/api/home/list?month=${encodeURIComponent(monthKey)}${of}`, {
          cache: 'no-store',
          signal,
        });
        const json = await res.json();
        if (signal.aborted) return;
        if (!res.ok) throw new Error(json.error);
        setData(json);
        setError(null);
      } catch {
        if (!signal.aborted) setError('Could not load everyone’s spending. Check your connection.');
      }
    },
    [apiFetch, monthKey, budgetId]
  );

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.visibilityState === 'visible') load(controller.signal);
    };
    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, refreshCount]);

  // Never show one month's entries under another's name.
  const current = data?.month === monthKey ? data : null;
  const items = current?.items ?? [];
  const groupOf = (item: HomeListItem) => item.person ?? (item.paid_by ? BILLS : null);
  const filters = [
    ...(current?.people ?? []).map(({ id, name }) => ({ id, name })),
    { id: BILLS, name: 'Bills' },
  ].filter(({ id }) => items.some((item) => groupOf(item) === id));
  const active = filters.some(({ id }) => id === filter) ? filter : null;
  const shown = active ? items.filter((item) => groupOf(item) === active) : items;
  const days = [...new Set(shown.map((item) => item.date))];
  const people = new Map((current?.people ?? []).map((person) => [person.id, person]));

  const chipClass = (on: boolean) =>
    `shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
      on ? 'border-ui-500 bg-ui-100 text-ui-900' : 'border-ui-200 bg-ui-0 text-ui-600'
    }`;

  return (
    <section aria-label="Everyone’s Spending" className="space-y-3">
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
      {!current && !error && <p className="py-8 text-center text-xs text-ui-500">Loading...</p>}

      {filters.length > 1 && (
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-pressed={active === null}
            onClick={() => setFilter(null)}
            className={chipClass(active === null)}
          >
            Everyone
          </button>
          {filters.map(({ id, name }) => {
            const person = people.get(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active === id}
                onClick={() => setFilter(id)}
                className={chipClass(active === id)}
              >
                {person ? (
                  <span className={`w-2 h-2 rounded-full ${DOTS[person.color]}`} />
                ) : (
                  <ReceiptText className="w-3.5 h-3.5" />
                )}
                {name}
              </button>
            );
          })}
        </div>
      )}

      {current && (
        <div className="flex items-baseline justify-between gap-2 px-1">
          <span className="text-xs text-ui-500">
            {shown.length === 1 ? '1 item' : `${shown.length} items`}
            {current.since?.startsWith(monthKey) &&
              `, recorded from ${formatDay(current.since, false)}`}
          </span>
          <strong className="text-lg font-extrabold text-ui-900 tabular-nums">
            {figure(sumOf(shown))}
          </strong>
        </div>
      )}
      {current && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-ui-300 px-4 py-8 text-center text-xs text-ui-500">
          Nothing yet. Whatever anyone in {budgetId ? 'this' : 'the home'} budget records will show
          here.
        </p>
      )}

      {days.map((day) => {
        const today = shown.filter((item) => item.date === day);
        return (
          <div key={day}>
            <h3 className="px-1 mb-1 flex justify-between gap-2 text-xs font-bold text-ui-600">
              {dayHeading(day)}
              <span className="tabular-nums">{figure(sumOf(today))}</span>
            </h3>
            <ul className="bg-ui-0 rounded-xl border border-ui-200 divide-y divide-ui-100 shadow-sm">
              {today.map((item) => {
                const person = item.person ? people.get(item.person) : undefined;
                return (
                  <li key={item.id} className="flex items-center gap-2.5 px-3 py-2">
                    {person ? (
                      <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${DOTS[person.color]}`} />
                    ) : !item.paid_by ? (
                      <span className="shrink-0 w-2.5 h-2.5 rounded-full bg-ui-300" />
                    ) : (
                      <ReceiptText className="shrink-0 -mx-0.5 w-3.5 h-3.5 text-ui-500" />
                    )}
                    <span className="flex-1 min-w-0">
                      <span className="block break-words text-sm text-ui-800">{item.items}</span>
                      <span className="block text-[11px] text-ui-500">
                        {person
                          ? person.name
                          : item.paid_by
                            ? `Bill, paid by ${item.paid_by}`
                            : 'Added before names were kept'}
                      </span>
                    </span>
                    <span className="text-sm font-bold text-ui-900 tabular-nums">
                      {figure(item.amount)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
