'use client';

import { figure, round } from '@/lib/money';
import React from 'react';
import MonthBars from '@/components/MonthBars';
import { BigFigure, Change, Headline, Legend, TrendCard } from '@/components/TrendParts';
import WhereItWent from '@/components/WhereItWent';
import { limitOf, type Category } from '@/lib/categories';
import { average, type ListTrends as Data } from '@/lib/trends';

/** One list, month beside month. */
export default function ListTrends({
  data,
  failed,
  spending = [],
  categories = [],
  own,
  barColor,
  wide,
  formatMonth,
  formatDate,
  onOpenMonth,
}: {
  /** Null until it has loaded. */
  data: Data | null;
  failed: boolean;
  /** What was bought in the open month, to show where it went. */
  spending?: Array<{
    id: string;
    items: string;
    type?: string;
    amount: number;
    entry_date?: string | null;
  }>;
  categories?: Category[];
  /** It is the viewer's own list. */
  own: boolean;
  barColor: string;
  wide: boolean;
  formatMonth: (monthKey: string) => string;
  formatDate: (date?: string | null) => string | null;
  onOpenMonth: (monthKey: string) => void;
}) {
  if (!data) {
    return failed ? (
      <p
        role="alert"
        className="py-8 text-center text-xs font-semibold text-rose-700 dark:text-rose-300"
      >
        Could not load Trends. Check your connection.
      </p>
    ) : (
      <p className="py-8 text-center text-xs text-ui-500">Loading...</p>
    );
  }
  const { month, today, compared, often } = data;
  const current = today.slice(0, 7);
  // Months before the first one used say nothing.
  const first = data.months.findIndex(({ count }) => count > 0);
  if (first < 0) {
    return (
      <p className="py-8 text-center text-xs text-ui-500">
        Nothing yet. Your months show here once something is spent.
      </p>
    );
  }
  const months = data.months.slice(first);
  const name = (key: string) => formatMonth(key).split(' ')[0];
  const before = data.months[data.months.length - 2];
  const budgets = [...new Set(months.map(({ budget }) => budget).filter((budget) => budget > 0))];
  const budgetLabel = own ? 'My Budget' : 'Budget';

  return (
    <div className="space-y-3 pc:grid pc:grid-cols-2 pc:items-start pc:gap-3 pc:space-y-0">
      <div className="space-y-3">
        <ListHeadline months={months} current={current} name={name} />
        <TrendCard
          title="Spent Each Month"
          note={`${wide ? 'Click' : 'Tap'} a month`}
        >
          <Legend
            items={[
              { name: 'Spent', color: barColor },
              ...(budgets.length > 0
                ? [
                    {
                      name:
                        budgets.length === 1
                          ? `${budgetLabel} ${figure(budgets[0])}`
                          : budgetLabel,
                    },
                  ]
                : []),
            ]}
          />
          <MonthBars
            months={months.map(({ month: key, spent, budget }) => ({
              month: key,
              parts: [{ name: 'Spent', amount: spent, color: barColor }],
              budget,
            }))}
            current={current}
            selected={month}
            formatMonth={formatMonth}
            onOpen={onOpenMonth}
          />
        </TrendCard>
      </div>
      <div className="space-y-3">
        {before.count > 0 && (
          <TrendCard title={compared.day ? 'By This Day' : `Compared With ${name(before.month)}`}>
            <dl className="mt-2 grid grid-cols-2 gap-3 tabular-nums">
              <BigFigure label={upTo(compared.day, name(month))} amount={compared.spent} />
              <BigFigure
                label={upTo(compared.day, name(before.month))}
                amount={compared.before}
                faded
              />
            </dl>
            <p className="mt-2 text-xs tabular-nums text-ui-600">
              <Change by={round(compared.spent - compared.before)} than={name(before.month)} />
            </p>
          </TrendCard>
        )}
        {(spending.some(({ type }) => type) || categories.some(limitOf)) && (
          <TrendCard title="Where It Went" note={name(month)}>
            <WhereItWent
              key={month}
              items={spending.map((item) => ({ ...item, date: item.entry_date }))}
              categories={categories}
            />
          </TrendCard>
        )}
        {often.length > 0 && (
          <TrendCard title="Bought Most Often" note="Last 3 months">
            <ul className="mt-1 divide-y divide-ui-100">
              {often.map((item) => (
                <li
                  key={item.name}
                  className="flex items-center justify-between gap-3 py-2 last:pb-0"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ui-900">
                      {item.name}
                    </span>
                    <span className="block text-xs text-ui-500">Last on {formatDate(item.last)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-ui-900">
                    {item.times} times
                  </span>
                </li>
              ))}
            </ul>
          </TrendCard>
        )}
      </div>
    </div>
  );
}

const upTo = (day: number | null, month: string) =>
  day === null ? month : day === 1 ? `1 ${month}` : `1–${day} ${month}`;

function ListHeadline({
  months,
  current,
  name,
}: {
  months: Data['months'];
  current: string;
  name: (monthKey: string) => string;
}) {
  const over = months.filter((month) => month.month < current && month.spent > 0);
  const planned = over.filter(({ budget }) => budget > 0);
  const within = planned.filter(({ spent, budget }) => spent <= budget);
  if (planned.length > 0) {
    const spare = average(planned.map(({ spent, budget }) => budget - spent));
    const last = planned[planned.length - 1];
    return (
      <Headline
        tone={last.spent <= last.budget ? 'good' : 'over'}
        title={
          planned.length === 1
            ? within.length === 1
              ? `${name(last.month)} stayed within budget`
              : `${name(last.month)} went over budget`
            : within.length === planned.length
              ? `Within budget ${planned.length} months in a row`
              : `Within budget in ${within.length} of ${planned.length} months`
        }
        note={`${figure(Math.abs(spare))} ${spare < 0 ? 'over' : 'left'}${
          planned.length > 1 ? ' on average' : ''
        }`}
      />
    );
  }
  if (over.length < 2) return null;
  return (
    <Headline
      tone="good"
      title={`${figure(average(over.map(({ spent }) => spent)))} a month on average`}
      note={`Over the last ${over.length} finished months`}
    />
  );
}
