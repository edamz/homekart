import React from 'react';
import { BigFigure, Change, TrendCard } from '@/components/TrendParts';
import type { ListTrends } from '@/lib/trends';

/** The open month beside the one before, both up to the same day. For the PC's Entries. */
export default function ByThisDay({
  data,
  formatMonth,
}: {
  data: ListTrends;
  formatMonth: (monthKey: string) => string;
}) {
  const { compared, month, months } = data;
  const before = months[months.length - 2]?.month;
  if (!before || (compared.spent === 0 && compared.before === 0)) return null;
  const name = (key: string) => formatMonth(key).split(' ')[0];
  const label = (key: string) => {
    if (compared.day === null) return name(key);
    const days = compared.day === 1 ? '1' : `1–${compared.day}`;
    return `${days} ${name(key)}`;
  };
  return (
    <TrendCard title={compared.day === null ? 'Month by Month' : 'By This Day'}>
      <dl className="mt-1.5 grid grid-cols-2 gap-3 tabular-nums">
        <BigFigure label={label(month)} amount={compared.spent} />
        <BigFigure label={label(before)} amount={compared.before} faded />
      </dl>
      {compared.before > 0 && (
        <p className="mt-1 text-xs text-ui-600">
          <Change by={compared.spent - compared.before} than={name(before)} />
        </p>
      )}
    </TrendCard>
  );
}
