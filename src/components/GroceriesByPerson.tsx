'use client';

import { ChevronDown, ChevronRight } from 'lucide-react';
import React, { useState } from 'react';
import { figure, round } from '@/lib/money';
import { budgetPacing } from '@/lib/pacing';
import type { EnvKey, HomeData } from '@/lib/people-types';
import { DOTS, NAME_PILLS } from '@/lib/themes';

const ROW = 'col-span-4 grid w-full grid-cols-subgrid items-center gap-x-2.5 py-2 text-left';

/** What each person has spent of their grocery money, a line each. Tapping one says more. */
export default function GroceriesByPerson({
  monthKey,
  people,
  total,
  isPlanned,
  canOpen,
  onOpen,
}: {
  monthKey: string;
  people: HomeData['people'];
  total: number;
  /** Someone contributes, so spending without a budget comes out of the other money. */
  isPlanned: boolean;
  /** Whether this person's own spending can be looked at. */
  canOpen: (id: EnvKey) => boolean;
  onOpen: (id: EnvKey) => void;
}) {
  const [opened, setOpened] = useState<EnvKey | null>(null);
  const withBudgetFirst = [
    ...people.filter((person) => person.budget > 0),
    ...people.filter((person) => person.budget <= 0),
  ];
  return (
    <section
      aria-labelledby="by-person"
      className="bg-ui-0 rounded-xl border border-ui-200 px-4 pt-3 pb-2 shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="by-person" className="text-sm font-bold text-ui-700">
          Groceries by Person
        </h2>
        <span className="text-sm font-extrabold text-ui-900 tabular-nums">{figure(total)}</span>
      </div>
      <ul
        aria-label="Groceries by person"
        className="mt-1 grid grid-cols-[auto_minmax(0,1fr)_auto_auto]"
      >
        {withBudgetFirst.map((person) => {
          const { id, name, budget } = person;
          const percent = budget > 0 ? Math.round((person.total / budget) * 100) : 0;
          const left = round(budget - person.total);
          const pacing = budget > 0 ? budgetPacing(monthKey, budget, left) : null;
          const fromRest = budget <= 0 && isPlanned && person.total > 0;
          const isOpen = opened === id;
          const hasMore = budget > 0 || fromRest || canOpen(id);
          const row = (
            <>
              <span
                className={`max-w-28 truncate justify-self-start rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${NAME_PILLS[person.color]}`}
              >
                {name}
              </span>
              {budget > 0 ? (
                <span className="block h-1.5 overflow-hidden rounded-full bg-ui-200">
                  <span
                    className={`block h-full rounded-full ${
                      percent >= 100
                        ? 'bg-rose-500'
                        : percent >= 80
                          ? 'bg-amber-400'
                          : DOTS[person.color]
                    }`}
                    style={{ width: `${Math.min(100, percent)}%` }}
                  />
                </span>
              ) : (
                <span className="text-[11px] leading-tight text-ui-500">
                  {person.active ? 'No grocery budget' : 'Turned off'}
                </span>
              )}
              <span className="text-right text-xs text-ui-500 tabular-nums">
                <strong
                  className={`text-sm ${left < 0 && budget > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ui-900'}`}
                >
                  {figure(person.total)}
                </strong>
                {budget > 0 && ` of ${figure(budget)}`}
              </span>
              {hasMore ? (
                <ChevronDown
                  className={`h-4 w-4 text-ui-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              ) : (
                <span />
              )}
            </>
          );
          return (
            <li key={id} className="col-span-4 grid grid-cols-subgrid">
              {hasMore ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpened(isOpen ? null : id)}
                  className={ROW}
                >
                  {row}
                </button>
              ) : (
                <div className={ROW}>{row}</div>
              )}
              {isOpen && hasMore && (
                <div className="col-span-4 mb-2 flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-ui-100 px-3 py-1.5 text-xs text-ui-600 tabular-nums">
                  <span className="py-1">
                    {budget > 0 ? (
                      <>
                        <strong
                          className={
                            left < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {figure(Math.abs(left))} {left < 0 ? 'over' : 'left'}
                        </strong>
                        {pacing && ` · ${pacing}`}
                        {!person.active && ' · turned off'}
                      </>
                    ) : fromRest ? (
                      'From the bills and other money'
                    ) : (
                      'No grocery budget this month'
                    )}
                  </span>
                  {canOpen(id) && (
                    <button
                      type="button"
                      aria-label={`Open ${name}'s spending`}
                      onClick={() => onOpen(id)}
                      className="flex items-center gap-0.5 py-1 font-semibold text-accent-text"
                    >
                      Open Spending
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
