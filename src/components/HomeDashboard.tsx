'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { budgetPacing } from '@/lib/pacing';
import { DOTS } from '@/lib/themes';
import type { EnvKey, HomePerson, OpenList } from '@/lib/people-types';

const REFRESH_MS = 30000;

/** The same figures and colours as the budget bar on each person's own list. */
function BudgetLine({
  monthKey,
  total,
  budget,
  bar,
}: {
  monthKey: string;
  total: number;
  budget: number;
  bar: string;
}) {
  const remaining = Math.round((budget - total) * 100) / 100;
  const percent = Math.min(100, Math.round((total / budget) * 100));
  const pacing = budgetPacing(monthKey, budget, remaining);
  return (
    <div className="mt-2">
      <div className="flex justify-between gap-2 text-[11px] mb-1 tabular-nums">
        <span className="text-ui-500">
          Budget: <strong className="text-ui-700">{budget.toLocaleString()}</strong>
        </span>
        <span
          className={`font-semibold ${
            remaining < 0
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {remaining >= 0
            ? `${remaining.toLocaleString()} left`
            : `${Math.abs(remaining).toLocaleString()} over`}
          {pacing && <span className="text-ui-500 font-normal"> · {pacing}</span>}
        </span>
      </div>
      <div className="w-full h-1.5 bg-ui-200 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            percent >= 100 ? 'bg-rose-500' : percent >= 80 ? 'bg-amber-400' : bar
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

interface HomeDashboardProps {
  monthKey: string;
  monthLabel: string;
  /** Lists this person can open. Tapping one of those people opens theirs. */
  lists: OpenList[];
  /** Goes up when the refresh button is tapped. */
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onOpen: (id: EnvKey) => void;
}

/** Everyone in the home budget, for admins and managers. */
export default function HomeDashboard({
  monthKey,
  monthLabel,
  lists,
  refreshCount,
  apiFetch,
  onOpen,
}: HomeDashboardProps) {
  const [data, setData] = useState<{ month: string; people: HomePerson[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const res = await apiFetch(`/api/home?month=${encodeURIComponent(monthKey)}`, {
          cache: 'no-store',
          signal,
        });
        const json = await res.json();
        if (signal.aborted) return;
        if (!res.ok) throw new Error(json.error);
        setData(json);
        setError(null);
      } catch {
        if (!signal.aborted) setError('Could not load Home. Check your connection.');
      }
    },
    [apiFetch, monthKey]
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

  // Never show one month's figures under another's name.
  const people = data?.month === monthKey ? data.people : null;
  const total = Math.round((people ?? []).reduce((sum, p) => sum + p.total, 0) * 100) / 100;
  const withoutBudget = (people ?? []).filter((person) => person.budget <= 0);
  const budget =
    withoutBudget.length === 0 ? (people ?? []).reduce((sum, p) => sum + p.budget, 0) : 0;

  return (
    <main className="flex-1 px-3 pt-3 space-y-3">
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
      {!people && !error && <p className="py-8 text-center text-xs text-ui-500">Loading...</p>}
      {people && (
        <>
          <section
            aria-label="Home total"
            className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold text-ui-700">Spent in {monthLabel}</h2>
              <span className="text-2xl font-extrabold text-ui-900 tabular-nums">
                {total.toLocaleString()}
              </span>
            </div>
            {budget > 0 && (
              <BudgetLine monthKey={monthKey} total={total} budget={budget} bar="bg-emerald-500" />
            )}
            {withoutBudget.length > 0 && (
              <p className="mt-1.5 text-[11px] text-ui-500">
                The amount left for the home shows once everyone has a budget. Still needed:{' '}
                {withoutBudget.map((person) => person.name).join(', ')}.
              </p>
            )}
          </section>

          <ul className="space-y-2">
            {people.map((person) => {
              const canOpen = lists.some((list) => list.id === person.id);
              const card = (
                <>
                  <span className="flex items-center gap-2">
                    <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${DOTS[person.color]}`} />
                    <span className="flex-1 min-w-0 truncate text-sm font-bold text-ui-900">
                      {person.name}
                      {!person.active && (
                        <span className="font-normal text-ui-500"> (turned off)</span>
                      )}
                    </span>
                    <span className="text-lg font-extrabold text-ui-900 tabular-nums">
                      {person.total.toLocaleString()}
                    </span>
                    {canOpen && <ChevronRight className="shrink-0 w-4 h-4 text-ui-400" />}
                  </span>
                  {person.budget > 0 ? (
                    <BudgetLine
                      monthKey={monthKey}
                      total={person.total}
                      budget={person.budget}
                      bar={DOTS[person.color]}
                    />
                  ) : (
                    <span className="mt-1 block text-[11px] text-ui-500">No budget set</span>
                  )}
                </>
              );
              const cardClass =
                'block w-full text-left bg-ui-0 rounded-xl border border-ui-200 px-4 py-3 shadow-sm';
              return (
                <li key={person.id}>
                  {canOpen ? (
                    <button
                      type="button"
                      aria-label={`Open ${person.name}'s list`}
                      onClick={() => onOpen(person.id)}
                      className={cardClass}
                    >
                      {card}
                    </button>
                  ) : (
                    <div className={cardClass}>{card}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
