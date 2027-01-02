'use client';

import { figure, sum } from '@/lib/money';
import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import SwipeRow, { useRowButtons } from '@/components/SwipeRow';
import ToBuyCard from '@/components/ToBuyCard';
import type { PracticeEntry } from '@/lib/practice';
import { parseSmartLine } from '@/lib/supabase';
import { THEMES } from '@/lib/themes';
import type { PersonColor } from '@/lib/people-types';

const cardClass = 'rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm';

/** Someone's made-up entries of a month, to add to and see the budget change. */
export default function PracticeEntries({
  name,
  color,
  monthName,
  entries,
  budget,
  wide,
  canAdd,
  envKey,
  apiFetch,
  formatDay,
  onAdd,
  onRemove,
  onOpenToBuy,
}: {
  name: string;
  color: PersonColor;
  monthName: string;
  entries: PracticeEntry[];
  /** 0 when they keep nothing for groceries. */
  budget: number;
  wide: boolean;
  canAdd: boolean;
  envKey: string;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  formatDay: (iso: string) => string;
  onAdd: (items: string, amount: number) => void;
  onRemove: (id: string) => void;
  onOpenToBuy: () => void;
}) {
  const buttons = useRowButtons();
  const [text, setText] = useState('');
  const ui = THEMES[color];
  const parsed = parseSmartLine(text);
  const spent = sum(entries.map(({ amount }) => amount));
  const left = sum([budget, -spent]);
  const percent = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const days = [...new Set(entries.map(({ date }) => date))];

  const addCard = canAdd && (
    <form
      aria-label="Add Spending"
      onSubmit={(e) => {
        e.preventDefault();
        if (!parsed || !(parsed.amount > 0)) return;
        onAdd(parsed.items, parsed.amount);
        setText('');
      }}
      className={cardClass}
    >
      <h2 className="mb-2 hidden text-sm font-bold text-ui-900 pc:block">Quick Add ({name})</h2>
      <div className="flex gap-1.5">
        <input
          type="text"
          autoComplete="off"
          aria-label="What was bought and how much"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Eggs, chicken 210"
          className={`min-w-0 flex-1 rounded-xl border border-ui-300 bg-ui-50 px-3 py-2.5 text-base text-ui-900 placeholder:text-ui-400 focus:outline-none pc:text-sm ${ui.focusBorder}`}
        />
        <button
          type="submit"
          aria-label="Add"
          disabled={!parsed || !(parsed.amount > 0)}
          className={`flex shrink-0 items-center justify-center rounded-xl px-4 ${ui.btnIcon}`}
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
    </form>
  );
  const budgetCard = (
    <section aria-label="Budget" className={cardClass}>
      <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums text-ui-600">
        <span>
          {budget > 0 ? 'Budget' : 'Spent'}{' '}
          <strong className="text-sm text-ui-900">{figure(budget || spent)}</strong>
        </span>
        {budget > 0 ? (
          <strong
            className={`text-sm ${
              left < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {figure(Math.abs(left))} {left < 0 ? 'over' : 'left'}
          </strong>
        ) : (
          <span>No grocery budget this month</span>
        )}
      </div>
      {budget > 0 && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ui-200">
          <div
            className={`h-full ${
              left <= 0 ? 'bg-rose-500' : percent >= 80 ? 'bg-amber-400' : ui.bar
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </section>
  );
  const list =
    entries.length === 0 ? (
      <div className="rounded-xl border border-dashed border-ui-300 bg-ui-0 px-4 py-12 text-center">
        <p className="text-sm font-medium text-ui-600">Nothing spent in {monthName}</p>
        {canAdd && (
          <p className="mt-1 text-xs text-ui-500">Add a made-up one and watch the budget change.</p>
        )}
      </div>
    ) : (
      <section aria-label="Spending" className={`${cardClass} space-y-3`}>
        {days.map((day) => {
          const its = entries.filter(({ date }) => date === day);
          return (
            <div key={day}>
              <h3 className="flex justify-between pb-1 text-xs font-bold text-ui-600">
                <span>{formatDay(day)}</span>
                {its.length > 1 && (
                  <span className="tabular-nums">
                    {figure(sum(its.map(({ amount }) => amount)))}
                  </span>
                )}
              </h3>
              <ul className="divide-y divide-ui-100 border-t border-ui-100">
                {its.map((entry) => (
                  <li key={entry.id} className="relative overflow-hidden text-sm text-ui-800">
                    <SwipeRow
                      name={entry.items}
                      enabled={canAdd}
                      onDelete={() => onRemove(entry.id)}
                      className="flex items-center gap-2"
                    >
                      <span className="min-w-0 flex-1 break-words py-1.5">{entry.items}</span>
                      <strong className="tabular-nums text-ui-900">{figure(entry.amount)}</strong>
                      {canAdd && buttons && (
                        <button
                          type="button"
                          aria-label={`Delete ${entry.items}`}
                          onClick={() => onRemove(entry.id)}
                          className="-mr-2 p-2.5 text-ui-400 hover:text-rose-600 dark:hover:text-rose-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </SwipeRow>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    );

  if (wide) {
    return (
      <main className="grid flex-1 grid-cols-[minmax(0,1fr)_20.5rem] items-start gap-3 px-3 pt-3">
        {list}
        <aside className="space-y-3">
          {addCard}
          {budgetCard}
          <ToBuyCard
            key={envKey}
            envKey={envKey}
            refreshCount={0}
            apiFetch={apiFetch}
            onOpen={onOpenToBuy}
          />
        </aside>
      </main>
    );
  }
  return (
    <main className="flex-1 space-y-3 px-3 pt-3">
      {addCard}
      {budgetCard}
      {list}
    </main>
  );
}
