'use client';

import { figure, round, sum } from '@/lib/money';
import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import BillTrend from '@/components/BillTrend';
import MonthBars from '@/components/MonthBars';
import { BigFigure, Change, Headline, Legend, TrendCard } from '@/components/TrendParts';
import { DOTS, NAME_PILLS } from '@/lib/themes';
import { average, type HomeTrends as Data, type TrendBill } from '@/lib/trends';

const GROCERIES = 'bg-emerald-600';
const BILLS = 'bg-violet-600 dark:bg-violet-500';

/** The home budget, month beside month, for admins and managers. */
export default function HomeTrends({
  month,
  refreshCount,
  wide,
  apiFetch,
  formatMonth,
  onOpenMonth,
}: {
  month: string;
  /** Goes up when the refresh button is tapped. */
  refreshCount: number;
  wide: boolean;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  formatMonth: (monthKey: string) => string;
  onOpenMonth: (monthKey: string) => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [openBill, setOpenBill] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setFailed(false);
    apiFetch(`/api/home/trends?month=${month}`, { cache: 'no-store', signal })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (!signal.aborted) setData(json);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [apiFetch, month, refreshCount]);

  if (failed) {
    return (
      <p
        role="alert"
        className="py-8 text-center text-xs font-semibold text-rose-700 dark:text-rose-300"
      >
        Could not load Trends. Check your connection.
      </p>
    );
  }
  if (!data) return <p className="py-8 text-center text-xs text-ui-500">Loading...</p>;
  if (data.months.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-ui-500">
        The home budget starts in {formatMonth(data.starts)}.
      </p>
    );
  }

  const { months, year } = data;
  const current = data.today.slice(0, 7);
  const name = (key: string) => formatMonth(key).split(' ')[0];
  const budgets = [...new Set(months.map(({ estimate }) => estimate))].filter((one) => one > 0);

  return (
    <div className="space-y-3 pc:grid pc:grid-cols-2 pc:items-start pc:gap-3 pc:space-y-0">
      <div className="space-y-3">
        <HomeHeadline data={data} name={name} />
        {months.length === 1 ? (
          <FirstMonth data={data} name={name} />
        ) : (
          <TrendCard title="Spent Each Month" note={`${wide ? 'Click' : 'Tap'} a month`}>
            <Legend
              items={[
                { name: 'Groceries', color: GROCERIES },
                { name: 'Bills', color: BILLS },
                ...(budgets.length > 0
                  ? [
                      {
                        name: budgets.length === 1 ? `Budget ${figure(budgets[0])}` : 'Budget',
                      },
                    ]
                  : []),
              ]}
            />
            <MonthBars
              months={months.map(({ month: key, estimate, spent, bills }) => ({
                month: key,
                parts: [
                  { name: 'Groceries', amount: round(spent - bills), color: GROCERIES },
                  { name: 'Bills', amount: bills, color: BILLS },
                ],
                budget: estimate,
              }))}
              current={current}
              selected={data.month}
              formatMonth={formatMonth}
              onOpen={onOpenMonth}
            />
          </TrendCard>
        )}
        <People data={data} name={name} />
      </div>
      <div className="space-y-3">
        {data.bills && data.bills.length > 0 && (
          <TrendCard
            title={`Bills in ${name(data.month)}`}
            note={`${figure(sum(data.bills.map(({ paid }) => paid ?? 0)))} paid`}
          >
            <ul className="mt-1 divide-y divide-ui-100 tabular-nums">
              {data.bills.map((bill) => (
                <BillRow
                  key={bill.id}
                  bill={bill}
                  month={data.month}
                  isOpen={openBill === bill.id}
                  onToggle={() => setOpenBill(openBill === bill.id ? null : bill.id)}
                  formatMonth={formatMonth}
                />
              ))}
            </ul>
          </TrendCard>
        )}
        {(months.length > 1 || year.finished > 0) && (
          <TrendCard title="This Year" note={data.month.slice(0, 4)}>
            <dl className="mt-2 grid grid-cols-2 gap-3 tabular-nums">
              <BigFigure label="Spent" amount={year.spent} />
              {year.finished > 0 && (
                <BigFigure
                  label={`${year.left < 0 ? 'Over' : 'Left'} After ${year.finished} ${
                    year.finished === 1 ? 'Month' : 'Months'
                  }`}
                  amount={Math.abs(year.left)}
                />
              )}
            </dl>
          </TrendCard>
        )}
      </div>
    </div>
  );
}

function HomeHeadline({ data, name }: { data: Data; name: (monthKey: string) => string }) {
  const current = data.today.slice(0, 7);
  const finished = data.months.filter(({ month, estimate }) => month < current && estimate > 0);
  if (finished.length === 0) {
    const last = data.months[data.months.length - 1];
    if (last.month !== current) return null;
    const left = round(last.estimate - last.spent);
    return (
      <Headline
        tone={Number(data.today.slice(8))}
        title={`${figure(last.spent)} spent by ${Number(data.today.slice(8))} ${name(last.month)}`}
        note={
          last.estimate > 0
            ? `${figure(Math.abs(left))} ${left < 0 ? 'over' : 'left of'} ${figure(last.estimate)}`
            : 'No budget set for this month yet'
        }
      />
    );
  }
  const within = finished.filter(({ spent, estimate }) => spent <= estimate).length;
  const last = finished[finished.length - 1];
  const spent = average(finished.map((month) => month.spent));
  const same = finished.every(({ estimate }) => estimate === last.estimate);
  return (
    <Headline
      tone={last.spent <= last.estimate ? 'good' : 'over'}
      title={
        finished.length === 1
          ? `${name(last.month)} ${within === 1 ? 'stayed within' : 'went over'} budget`
          : within === finished.length
            ? `Within budget ${within} months in a row`
            : `Within budget in ${within} of ${finished.length} months`
      }
      note={`${figure(spent)} spent${finished.length > 1 ? ' on average' : ''}${
        same ? `, of ${figure(last.estimate)}` : ''
      }`}
    />
  );
}

/** With nothing to compare yet, how far the only month has come. */
function FirstMonth({ data, name }: { data: Data; name: (monthKey: string) => string }) {
  const [{ month, estimate, spent, bills }] = data.months;
  const keeps = sum(data.people.map(({ months }) => months[0].budget));
  const running = month === data.today.slice(0, 7);
  return (
    <TrendCard title={`${name(month)}${running ? ' So Far' : ''}`}>
      <div className="mt-2 space-y-3">
        <Bar label="Groceries" amount={round(spent - bills)} of={keeps} color={GROCERIES} />
        <Bar label="Bills" amount={bills} of={round(estimate - keeps)} color={BILLS} />
      </div>
      {running && (
        <p className="mt-3 border-t border-ui-100 pt-2.5 text-xs text-ui-500">
          Months are compared here from next month.
        </p>
      )}
    </TrendCard>
  );
}

function Bar({
  label,
  amount,
  of,
  color,
}: {
  label: React.ReactNode;
  amount: number;
  of: number;
  color: string;
}) {
  const over = round(amount - of);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm tabular-nums">
        <span className="min-w-0 truncate text-ui-700">{label}</span>
        <span className="shrink-0 text-ui-500">
          <strong className="text-ui-900">{figure(amount)}</strong>
          {of > 0 && ` of ${figure(of)}`}
        </span>
      </div>
      {of > 0 && (
        <div className="mt-1.5 h-2 overflow-hidden rounded-r bg-ui-200">
          <div
            className={`h-full rounded-r ${color}`}
            style={{ width: `${Math.min(100, (amount / of) * 100)}%` }}
          />
        </div>
      )}
      {of > 0 && over > 0 && (
        <p className="mt-1 text-xs font-bold tabular-nums text-rose-700 dark:text-rose-300">
          ▲ {figure(over)} over
        </p>
      )}
    </div>
  );
}

function People({ data, name }: { data: Data; name: (monthKey: string) => string }) {
  if (data.people.length === 0) return null;
  const current = data.today.slice(0, 7);
  const max = Math.max(
    1,
    ...data.people.flatMap(({ months }) => months.flatMap(({ spent, budget }) => [spent, budget]))
  );
  const pill = (person: Data['people'][number]) => (
    <span
      className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-bold ${NAME_PILLS[person.color]}`}
    >
      {person.name}
    </span>
  );
  if (data.months.length === 1) {
    return (
      <TrendCard title="Groceries by Person">
        <div className="mt-2 space-y-3">
          {data.people.map((person) => (
            <Bar
              key={person.id}
              label={pill(person)}
              amount={person.months[0].spent}
              of={person.months[0].budget}
              color={DOTS[person.color]}
            />
          ))}
        </div>
      </TrendCard>
    );
  }
  return (
    <TrendCard title="Groceries by Person">
      <ul className="mt-1 divide-y divide-ui-100">
        {data.people.map((person) => {
          const done = person.months.filter(
            ({ spent, budget }, index) =>
              data.months[index].month < current && (spent > 0 || budget > 0)
          );
          const spent = average(done.map((month) => month.spent));
          const keeps = done[done.length - 1]?.budget ?? 0;
          const same = done.every(({ budget }) => budget === keeps);
          const over = person.months.flatMap((month, index) =>
            month.budget > 0 && month.spent > month.budget ? [data.months[index].month] : []
          );
          return (
            <li
              key={person.id}
              className="flex items-center justify-between gap-3 py-2.5 last:pb-0"
            >
              <div className="min-w-0 text-xs tabular-nums">
                {pill(person)}
                <p className="mt-1 text-ui-500">
                  {done.length > 0
                    ? `Average ${figure(spent)}${same && keeps > 0 ? ` of ${figure(keeps)}` : ''}`
                    : 'Nothing before this month'}
                </p>
                {over.length > 0 && (
                  <p className="font-bold text-rose-700 dark:text-rose-300">
                    ▲ Over in{' '}
                    {over.length > 2
                      ? `${over.length} months`
                      : over.map((key) => name(key).slice(0, 3)).join(' and ')}
                  </p>
                )}
              </div>
              <span
                role="img"
                aria-label={person.months
                  .map((month, index) => `${name(data.months[index].month)} ${figure(month.spent)}`)
                  .join(', ')}
                className="flex h-9 shrink-0 items-end"
              >
                {person.months.map(({ spent: amount, budget }, index) => (
                  <span
                    key={data.months[index].month}
                    className="relative flex h-full w-[21px] items-end justify-center"
                  >
                    <span
                      className={`w-3.5 rounded-t-[3px] ${DOTS[person.color]} ${
                        data.months[index].month === current ? 'opacity-60' : ''
                      }`}
                      style={{ height: `${(amount / max) * 100}%` }}
                    />
                    {budget > 0 && (
                      <span
                        className="absolute inset-x-0 h-[1.5px] bg-ui-900"
                        style={{ bottom: `calc(${(budget / max) * 100}% - 1px)` }}
                      />
                    )}
                  </span>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </TrendCard>
  );
}

/** A bill, which opens what it cost each month. */
function BillRow({
  bill,
  month,
  isOpen,
  onToggle,
  formatMonth,
}: {
  bill: TrendBill;
  month: string;
  isOpen: boolean;
  onToggle: () => void;
  formatMonth: (monthKey: string) => string;
}) {
  const { usual, paid, last, amount, occasional, payments } = bill;
  const isEmpty = payments.length === 0;
  const note = occasional
    ? 'Paid every few months'
    : usual !== null
      ? `Usually ${figure(usual)}`
      : amount !== null
        ? `Set at ${figure(amount)}`
        : 'Different each month';
  return (
    <li className="py-2 last:pb-0">
      <button
        type="button"
        aria-expanded={isEmpty ? undefined : isOpen}
        disabled={isEmpty}
        onClick={onToggle}
        className="flex w-full items-center gap-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ui-900">{bill.name}</span>
          <span className="block text-xs text-ui-500">{note}</span>
        </span>
        <span className="shrink-0 text-right text-xs text-ui-500">
          <span className="block text-sm font-bold text-ui-900">
            {paid === null ? '–' : figure(paid)}
          </span>
          {paid !== null
            ? usual !== null && <Change by={paid - usual} />
            : occasional
              ? last
                ? `Last ${figure(last.amount)} in ${formatMonth(last.month).split(' ')[0]}`
                : 'None yet'
              : 'Not paid yet'}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ui-500 ${isOpen ? 'rotate-180' : ''} ${
            isEmpty ? 'invisible' : ''
          }`}
        />
      </button>
      {isOpen && !isEmpty && (
        <BillTrend
          key={month}
          bill={bill.name}
          payments={payments}
          usual={usual}
          month={month}
          color={BILLS}
          formatMonth={formatMonth}
        />
      )}
    </li>
  );
}
