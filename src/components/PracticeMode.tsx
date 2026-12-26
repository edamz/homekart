'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import HomeBills from '@/components/HomeBills';
import HomeDashboard from '@/components/HomeDashboard';
import HomeYear from '@/components/HomeYear';
import ReportCard from '@/components/ReportCard';
import { fieldClass } from '@/components/SignIn';
import type { HomeMember } from '@/lib/home-rules';
import {
  PRACTICE_EXAMPLES,
  PRACTICE_MONTHS,
  practicePeople,
  startPractice,
  type Practice,
  type PracticeExample,
} from '@/lib/practice';
import type { ReportOptions } from '@/lib/report';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { NAME_PILLS } from '@/lib/themes';
import { useHomeReport } from '@/lib/use-home-report';

const VIEWS = { budget: 'Budget', report: 'Report', year: 'Year' } as const;
type View = keyof typeof VIEWS;
const REPORT_OPTIONS: ReportOptions = { dates: true, numbers: false, bills: true };
const EXAMPLES = Object.keys(PRACTICE_EXAMPLES) as PracticeExample[];

function Choices<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: Array<[T, string]>;
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-3 gap-1 rounded-xl bg-ui-200 p-1"
    >
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onPick(key)}
          className={`rounded-lg px-1 py-1.5 text-xs font-semibold ${
            key === value ? 'bg-red-700 text-white shadow-sm' : 'text-ui-600'
          }`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/**
 * The home budget with made-up figures, for the admin to try things out. It uses
 * the real screens and sums, but nothing leaves the phone.
 */
export default function PracticeMode({
  who,
  themeKey,
  formatMonth,
  apiFetch,
  onClose,
}: {
  who: string;
  /** The style reports are shown in. */
  themeKey: ReportThemeKey;
  formatMonth: (monthKey: string) => string;
  /** Only to read who is in the home budget. */
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
}) {
  const [people, setPeople] = useState<HomeMember[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [example, setExample] = useState<PracticeExample>('one_over');
  const [practice, setPractice] = useState<Practice | null>(null);
  /** Goes up with each start, so every screen begins fresh. */
  const [round, setRound] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [month, setMonth] = useState(PRACTICE_MONTHS[1]);
  const [view, setView] = useState<View>('budget');
  const [typed, setTyped] = useState<Record<string, string>>({});

  // In braces, as newer browsers return something here that React would take for a cleanup.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let closed = false;
    setFailed(false);
    apiFetch('/api/home', { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (closed) return;
        const found = practicePeople(json);
        setPeople(found);
        setPractice(startPractice(found, who, 'one_over'));
      })
      .catch(() => {
        if (!closed) setFailed(true);
      });
    return () => {
      closed = true;
    };
  }, [apiFetch, who, attempt]);

  const start = (next: PracticeExample) => {
    if (!people) return;
    setExample(next);
    setPractice(startPractice(people, who, next));
    setRound((count) => count + 1);
    setTyped({});
    setMonth(PRACTICE_MONTHS[1]);
    setView('budget');
  };

  const practiceFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      if (!practice) throw new Error('Not started');
      // The year goes up to the month that is open.
      return practice.fetch(url.includes('/year') ? `${url}&current=${month}` : url, init);
    },
    [practice, month]
  );
  const { report } = useHomeReport({
    open: practice !== null && view === 'report',
    period: 'month',
    monthKey: month,
    withBills: true,
    options: REPORT_OPTIONS,
    refreshCount: refresh,
    apiFetch: practiceFetch,
    formatMonth,
  });

  const openMonth = (key: string) => {
    if (!PRACTICE_MONTHS.includes(key)) return;
    setMonth(key);
    setTyped({});
    setView('budget');
  };
  const buy = (id: string, value: string) => {
    setTyped((all) => ({ ...all, [id]: value }));
    const amount = Math.round(Number(value || 0) * 100) / 100;
    if (!(amount >= 0 && amount <= 1e9)) return;
    practice?.setBought(month, id, amount);
    setRefresh((count) => count + 1);
  };
  const changed = () => setRefresh((count) => count + 1);
  const name = (key: string) => formatMonth(key).split(' ')[0];
  const before = PRACTICE_MONTHS[PRACTICE_MONTHS.indexOf(month) - 1];

  return (
    <div className="min-h-screen max-w-lg mx-auto bg-ui-50 pb-24 shadow-xl pc:max-w-5xl">
      <header className="sticky top-0 z-20 bg-red-700 px-4 pb-2.5 pt-3.5 text-white shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold">Practice Mode</h1>
            <p className="text-xs">Made-up figures. Nothing here is saved or sent.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-2 text-xs font-bold text-red-800"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>
      </header>

      {!practice || !people ? (
        <div className="py-10 text-center text-xs text-ui-500">
          {failed ? (
            <>
              <p role="alert">Could not start. Check your connection.</p>
              <button
                type="button"
                onClick={() => setAttempt((count) => count + 1)}
                className="mt-3 rounded-xl border border-ui-300 px-4 py-2 font-semibold text-ui-700"
              >
                Try Again
              </button>
            </>
          ) : (
            <p>Loading...</p>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-3 px-3 pt-3">
            <section
              aria-label="Example"
              className="rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-ui-700">
                  How Did {name(PRACTICE_MONTHS[0])} Go?
                </h2>
                <button
                  type="button"
                  onClick={() => start(example)}
                  className="-my-2 py-2 text-xs font-semibold text-red-700 dark:text-red-300"
                >
                  Start Again
                </button>
              </div>
              <div className="mt-2">
                <Choices
                  label="Example"
                  options={EXAMPLES.map((key) => [key, PRACTICE_EXAMPLES[key].name])}
                  value={example}
                  onPick={start}
                />
              </div>
            </section>
            <div className="space-y-2 pc:grid pc:grid-cols-2 pc:gap-3 pc:space-y-0">
              <Choices
                label="Month"
                options={PRACTICE_MONTHS.map((key) => [key, name(key)])}
                value={month}
                onPick={(key) => {
                  setMonth(key);
                  setTyped({});
                }}
              />
              <Choices
                label="View"
                options={Object.entries(VIEWS) as Array<[View, string]>}
                value={view}
                onPick={setView}
              />
            </div>
            {view === 'budget' && (
              <section
                aria-label="Groceries Bought"
                className="rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm"
              >
                <h2 className="text-sm font-bold text-ui-700">Groceries Bought in {name(month)}</h2>
                <p className="mt-0.5 text-xs text-ui-500">
                  Type any total for each person, in place of their entries.
                  {before && ` To change what ${name(before)} came to, open ${name(before)}.`}
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {people.map((person) => (
                    <label key={person.id} className="min-w-0">
                      <span
                        className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-bold ${NAME_PILLS[person.color]}`}
                      >
                        {person.name}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        placeholder="0"
                        value={typed[person.id] ?? (practice.bought(month, person.id) || '')}
                        onChange={(e) => buy(person.id, e.target.value)}
                        className={`mt-1 tabular-nums ${fieldClass}`}
                      />
                    </label>
                  ))}
                </div>
              </section>
            )}
          </div>

          {view === 'budget' && (
            <HomeDashboard
              key={round}
              monthKey={month}
              monthLabel={formatMonth(month)}
              lists={[]}
              refreshCount={refresh}
              apiFetch={practiceFetch}
              onOpen={() => {}}
              canEdit
              formatMonth={formatMonth}
              onOpenMonth={openMonth}
              onChanged={() => {}}
              renderBills={(leftForBills) => (
                <HomeBills
                  key={month}
                  monthKey={month}
                  today={`${month}-01`}
                  refreshCount={refresh}
                  leftForBills={leftForBills}
                  apiFetch={practiceFetch}
                  onChanged={changed}
                />
              )}
            />
          )}
          {view === 'report' && (
            <main className="px-3 pt-3">
              {report ? (
                <div
                  className={`w-full overflow-hidden rounded-2xl pc:max-w-md ${REPORT_THEMES[themeKey].outerCanvas}`}
                >
                  <ReportCard report={report} theme={REPORT_THEMES[themeKey]} />
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-ui-500">Loading...</p>
              )}
            </main>
          )}
          {view === 'year' && (
            <main className="px-3 pt-3 pc:max-w-lg">
              <HomeYear
                year={month.slice(0, 4)}
                refreshCount={refresh}
                apiFetch={practiceFetch}
                formatMonth={formatMonth}
                onOpenMonth={openMonth}
              />
            </main>
          )}
        </>
      )}
    </div>
  );
}
