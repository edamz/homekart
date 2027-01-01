'use client';

import React, { useState } from 'react';
import { BigFigure } from '@/components/TrendParts';
import { figure, sum } from '@/lib/money';
import type { PaidMonth } from '@/lib/people-types';
import { monthsUpTo } from '@/lib/trends';

const HEIGHT = 104;
const MONTHS = 12;

/** What one bill cost month by month, with a line at what it usually does. */
export default function BillTrend({
  bill,
  payments,
  usual,
  month,
  color,
  formatMonth,
}: {
  bill: string;
  /** Oldest first, with the open month last if it is paid. Never empty. */
  payments: PaidMonth[];
  usual: number | null;
  /** The open month. */
  month: string;
  color: string;
  formatMonth: (monthKey: string) => string;
}) {
  const last = payments[payments.length - 1];
  const [picked, setPicked] = useState(last.month);
  const paidIn = new Map(payments.map((payment) => [payment.month, payment.amount]));
  // Months without a payment stay as gaps, but not before the first or after the last.
  const shown = monthsUpTo(month, MONTHS).filter(
    (key) => key >= payments[0].month && key <= last.month
  );
  const inChart = payments.filter((payment) => shown.includes(payment.month));
  const amounts = inChart.map(({ amount }) => amount);
  const highest = inChart.reduce<PaidMonth | null>(
    (top, payment) => (top && top.amount > payment.amount ? top : payment),
    null
  );
  const differs = new Set(amounts).size > 1;
  const year = month.slice(0, 4);
  const inYear = payments.filter((payment) => payment.month.startsWith(year));
  const max = Math.max(1, usual ?? 0, ...amounts);
  const height = (amount: number) => (amount / max) * HEIGHT;
  const name = (key: string) => formatMonth(key).split(' ')[0];
  const chosen = paidIn.has(picked) && shown.includes(picked) ? picked : last.month;
  // The newest amount is left out where it would run into the highest one.
  const room = shown.length > 6 ? 3 : 2;
  const isLabelled = (key: string) =>
    differs &&
    (key === highest?.month ||
      (key === last.month &&
        shown.indexOf(last.month) - shown.indexOf(highest?.month ?? '') >= room));

  return (
    <div className="pb-1 pt-2 tabular-nums">
      {shown.length > 1 && (
        <>
          <div
            role="group"
            aria-label={`${bill} by Month`}
            className="relative flex justify-center border-b border-ui-300"
            style={{ height: HEIGHT + 20 }}
          >
            {shown.map((key) => {
              const amount = paidIn.get(key);
              if (amount === undefined) return <span key={key} className="max-w-16 flex-1" />;
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`${formatMonth(key)}: ${figure(amount)}`}
                  aria-pressed={key === chosen}
                  onClick={() => setPicked(key)}
                  onMouseEnter={() => setPicked(key)}
                  className="relative h-full min-w-0 max-w-16 flex-1"
                >
                  <span
                    className={`absolute inset-x-0 bottom-0 mx-auto w-3/5 max-w-6 rounded-t ${color} ${
                      key === chosen ? '' : 'opacity-60'
                    }`}
                    style={{ height: Math.max(1, height(amount)) }}
                  />
                  {isLabelled(key) && (
                    <span
                      className={`absolute whitespace-nowrap text-[11px] font-bold text-ui-900 ${
                        key === last.month ? 'right-0' : 'left-1/2 -translate-x-1/2'
                      }`}
                      style={{ bottom: height(amount) + 3 }}
                    >
                      {figure(Math.round(amount))}
                    </span>
                  )}
                </button>
              );
            })}
            {usual !== null && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-ui-600"
                style={{ bottom: height(usual) - 1 }}
              />
            )}
          </div>
          <div aria-hidden className="flex justify-center pt-1.5 text-center text-ui-500">
            {shown.map((key) => (
              <span
                key={key}
                className={`min-w-0 max-w-16 flex-1 ${shown.length > 8 ? 'text-[10px]' : 'text-xs'} ${
                  key === chosen ? 'font-bold text-ui-900' : ''
                }`}
              >
                {name(key).slice(0, 3)}
              </span>
            ))}
          </div>
        </>
      )}
      <p className="mt-2 text-xs font-bold text-ui-900">
        {formatMonth(chosen)}: {figure(paidIn.get(chosen) ?? 0)}
      </p>
      <dl className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-2">
        {usual !== null && (
          <BigFigure label={shown.length > 1 ? 'Usually (Dashed)' : 'Usually'} amount={usual} />
        )}
        {differs && highest && (
          <BigFigure
            label={`Highest, ${name(highest.month).slice(0, 3)}`}
            amount={highest.amount}
          />
        )}
        {inYear.length > 0 && (
          <BigFigure label={`Paid in ${year}`} amount={sum(inYear.map(({ amount }) => amount))} />
        )}
      </dl>
    </div>
  );
}
