'use client';

import React, { useEffect, useState } from 'react';
import type { YearMonth } from '@/lib/people-types';

interface YearData {
  year: string;
  current: string;
  starts: string;
  months: YearMonth[];
}

const round = (value: number) => Math.round(value * 100) / 100;
const sum = (values: number[]) => round(values.reduce((total, value) => total + value, 0));

/** Each month's estimate beside what was spent, for admins and managers. */
export default function HomeYear({
  year,
  refreshCount,
  apiFetch,
  formatMonth,
  onOpenMonth,
}: {
  year: string;
  /** Goes up when the refresh button is tapped. */
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  formatMonth: (monthKey: string) => string;
  onOpenMonth: (monthKey: string) => void;
}) {
  const [data, setData] = useState<YearData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setFailed(false);
    apiFetch(`/api/home/year?year=${year}`, { cache: 'no-store', signal })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (!signal.aborted) setData(json);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [apiFetch, year, refreshCount]);

  const shown = data?.year === year ? data : null;
  const months = shown?.months ?? [];
  const max = Math.max(1, ...months.flatMap(({ spent, estimate }) => [spent, estimate]));
  const finished = months.filter(({ month, spent }) => month < (shown?.current ?? '') && spent > 0);

  return (
    <section
      aria-label={`Home in ${year}`}
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-ui-500">Home in {year}</h2>
        {months.length > 0 && (
          <span className="flex items-center gap-3 text-[11px] text-ui-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-2 rounded-r bg-emerald-600" />
              Spent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-0.5 h-3 bg-ui-900" />
              Estimate
            </span>
          </span>
        )}
      </div>

      {failed ? (
        <p role="alert" className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
          Could not load the year. Check your connection.
        </p>
      ) : !shown ? (
        <p className="py-6 text-center text-xs text-ui-500">Loading...</p>
      ) : months.length === 0 ? (
        <p className="mt-2 text-xs text-ui-500">
          {year < shown.starts.slice(0, 4) || shown.current < shown.starts
            ? `Starts with ${formatMonth(shown.starts)}.`
            : 'Nothing yet.'}
        </p>
      ) : (
        <>
          <ul className="mt-2 space-y-1">
            {months.map(({ month, spent, estimate }) => {
              const over = round(spent - estimate);
              return (
                <li key={month}>
                  <button
                    type="button"
                    onClick={() => onOpenMonth(month)}
                    className="w-full py-1 text-left"
                  >
                    <span className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                      <span className="font-semibold text-ui-700">
                        {formatMonth(month).split(' ')[0]}
                        {month === shown.current && (
                          <span className="font-normal text-ui-500"> so far</span>
                        )}
                      </span>
                      <span className="text-ui-600">
                        <strong className="text-ui-900">{spent.toLocaleString()}</strong>
                        {estimate > 0 && ` of ${estimate.toLocaleString()}`}
                        {estimate > 0 && over > 0 && (
                          <strong className="text-rose-700 dark:text-rose-300">
                            {' '}
                            · {over.toLocaleString()} over
                          </strong>
                        )}
                      </span>
                    </span>
                    <span className="relative mt-1 block h-3">
                      <span
                        className="absolute left-0 top-0.5 h-2 rounded-r bg-emerald-600"
                        style={{ width: `${(spent / max) * 100}%` }}
                      />
                      {estimate > 0 && (
                        <span
                          className="absolute top-0 h-3 w-0.5 bg-ui-900 ring-1 ring-ui-0"
                          style={{ left: `calc(${(estimate / max) * 100}% - 2px)` }}
                        />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <dl className="mt-2 pt-2 border-t border-ui-100 grid grid-cols-2 gap-3 text-xs tabular-nums">
            <div>
              <dt className="text-ui-500">Spent This Year</dt>
              <dd className="font-bold text-ui-900">
                {sum(months.map(({ spent }) => spent)).toLocaleString()}
              </dd>
            </div>
            {finished.length > 1 && (
              <div>
                <dt className="text-ui-500">Average Finished Month</dt>
                <dd className="font-bold text-ui-900">
                  {Math.round(
                    sum(finished.map(({ spent }) => spent)) / finished.length
                  ).toLocaleString()}
                </dd>
              </div>
            )}
          </dl>
        </>
      )}
    </section>
  );
}
