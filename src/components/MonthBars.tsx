'use client';

import React, { useState } from 'react';
import { round } from '@/lib/trends';

const HEIGHT = 128;

export interface BarMonth {
  month: string;
  /** From the bottom up. */
  parts: Array<{ name: string; amount: number; color: string }>;
  /** 0 when there is none. */
  budget: number;
}

/** Spending side by side, one bar a month, each with a line at its budget. */
export default function MonthBars({
  months,
  current,
  selected,
  formatMonth,
  onOpen,
}: {
  months: BarMonth[];
  /** The month still running, drawn lighter. */
  current: string;
  selected: string;
  formatMonth: (monthKey: string) => string;
  onOpen: (monthKey: string) => void;
}) {
  /** The one under the mouse. */
  const [pointed, setPointed] = useState<string | null>(null);
  const spentIn = ({ parts }: BarMonth) =>
    round(parts.reduce((sum, { amount }) => sum + amount, 0));
  const max = Math.max(1, ...months.flatMap((bar) => [spentIn(bar), bar.budget]));
  const height = (amount: number) => (Math.max(0, amount) / max) * HEIGHT;
  const shown = months.find(({ month }) => month === (pointed ?? selected)) ?? months.at(-1);

  const describe = (bar: BarMonth) => {
    const spent = spentIn(bar);
    const left = round(bar.budget - spent);
    if (bar.budget <= 0) return { spent, rest: '' };
    return {
      spent,
      rest:
        left < 0
          ? `${Math.abs(left).toLocaleString()} over ${bar.budget.toLocaleString()}`
          : `${left.toLocaleString()} left of ${bar.budget.toLocaleString()}`,
    };
  };
  const name = (month: string) =>
    `${formatMonth(month).split(' ')[0]}${month === current ? ' so far' : ''}`;

  return (
    <div>
      <div className="flex border-b border-ui-300">
        {months.map((bar) => {
          const { spent, rest } = describe(bar);
          const over = bar.budget > 0 ? round(spent - bar.budget) : 0;
          const parts = bar.parts.filter(({ amount }) => amount > 0);
          return (
            <button
              key={bar.month}
              type="button"
              aria-label={`${formatMonth(bar.month)}: ${spent.toLocaleString()} spent${rest && `, ${rest}`}`}
              onClick={() => onOpen(bar.month)}
              onMouseEnter={() => setPointed(bar.month)}
              onMouseLeave={() => setPointed(null)}
              className="group relative min-w-0 flex-1"
              style={{ height: HEIGHT + 30 }}
            >
              <span
                className={`absolute inset-x-0 bottom-0 mx-auto flex w-3/5 max-w-6 flex-col-reverse gap-0.5 transition-opacity group-hover:opacity-80 ${
                  bar.month === current ? 'opacity-60' : ''
                }`}
              >
                {parts.map((part, index) => (
                  <span
                    key={part.name}
                    className={`block ${part.color} ${index === parts.length - 1 ? 'rounded-t' : ''}`}
                    // The gap between two parts comes off the upper one.
                    style={{ height: Math.max(1, height(part.amount) - (index > 0 ? 2 : 0)) }}
                  />
                ))}
              </span>
              {bar.budget > 0 && (
                <span
                  className="absolute inset-x-0 mx-auto h-0.5 w-4/5 max-w-10 bg-ui-900 ring-2 ring-ui-0"
                  style={{ bottom: height(bar.budget) - 1 }}
                />
              )}
              {over > 0 && (
                <span
                  className="absolute inset-x-0 text-center text-[10px] font-bold leading-[11px] tabular-nums text-rose-700 dark:text-rose-300"
                  style={{ bottom: height(spent) + 4 }}
                >
                  ▲ {Math.round(over).toLocaleString()}
                  <br />
                  over
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div aria-hidden className="flex pt-1.5 text-center text-xs">
        {months.map(({ month }) => (
          <span
            key={month}
            className={`flex-1 ${month === selected ? 'font-bold text-ui-900' : 'text-ui-500'}`}
          >
            {formatMonth(month).slice(0, 3)}
          </span>
        ))}
      </div>
      {shown && (
        <p className="mt-2.5 border-t border-ui-100 pt-2.5 text-xs tabular-nums text-ui-500">
          <strong className="text-ui-900">
            {name(shown.month)}: {describe(shown).spent.toLocaleString()}
          </strong>
          {describe(shown).rest && ` · ${describe(shown).rest}`}
          {shown.parts.length > 1 &&
            pointed !== null &&
            shown.parts.map((part) => ` · ${part.name} ${part.amount.toLocaleString()}`)}
        </p>
      )}
    </div>
  );
}
