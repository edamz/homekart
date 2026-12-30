'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Choice from '@/components/Choice';
import ReportActions from '@/components/ReportActions';
import ReportCard from '@/components/ReportCard';
import { MONTHLY_CATEGORIES, type Category } from '@/lib/categories';
import { HOME_NAME } from '@/lib/budget-name';
import { listReport, listYearReport, type ReportEntry } from '@/lib/list-report';
import { reportAsCsv, type ReportOptions } from '@/lib/report';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { useHomeReport } from '@/lib/use-home-report';

const OPTIONS_KEY = 'homekart_report_options';
const DEFAULT_OPTIONS: ReportOptions = { dates: true, numbers: false, bills: true };

/** The home budget or one list, for a month or a year, to look at and share. */
export default function ReportTab({
  practice = false,
  home,
  onPickHome,
  seesHome,
  seesBills,
  homeName,
  listName,
  listLabel,
  envKey,
  monthKey,
  currentMonth,
  entries,
  categories = MONTHLY_CATEGORIES,
  budget,
  forGroceries,
  refreshCount,
  apiFetch,
  formatMonth,
  formatDate,
  themeKey,
  onSelectTheme,
  ui,
  onError,
}: {
  /** Made-up figures, which are only looked at and say so. */
  practice?: boolean;
  /** Shows the home budget instead of the open list. */
  home: boolean;
  onPickHome: (home: boolean) => void;
  seesHome: boolean;
  seesBills: boolean;
  /** What the home budget was named, if anything. */
  homeName?: string | null;
  listName: string;
  /** What the open list is called in the switch. */
  listLabel: string;
  envKey: string;
  monthKey: string;
  currentMonth: string;
  /** The open month's. */
  entries: ReportEntry[];
  /** The open list's, where it has any. */
  categories?: Category[];
  budget: number;
  forGroceries: boolean;
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  formatMonth: (monthKey: string) => string;
  formatDate: (date?: string | null) => string | null;
  themeKey: ReportThemeKey;
  onSelectTheme: (key: ReportThemeKey) => void;
  ui: { btnPrimary: string; toggleOn: string };
  onError: (message: string | null) => void;
}) {
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [yearEntries, setYearEntries] = useState<{ env: string; entries: ReportEntry[] } | null>(
    null
  );
  const [yearFailed, setYearFailed] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const showsHome = home && seesHome;
  const year = monthKey.slice(0, 4);
  const theme = REPORT_THEMES[themeKey];

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null');
      if (saved) setOptions({ ...DEFAULT_OPTIONS, ...saved });
    } catch {
      // Ignore storage errors
    }
  }, []);
  const setOption = (key: keyof ReportOptions) => {
    const next = { ...options, [key]: !options[key] };
    setOptions(next);
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const homeBudget = useHomeReport({
    open: showsHome,
    period,
    monthKey,
    withBills: seesBills,
    options,
    refreshCount,
    apiFetch,
    formatMonth,
  });

  const needsYear = !showsHome && period === 'year';
  useEffect(() => {
    if (!needsYear) return;
    let closed = false;
    setYearFailed(false);
    setYearEntries(null);
    apiFetch(`/api/entries?all=true&env=${encodeURIComponent(envKey)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !Array.isArray(json.entries)) throw new Error(json.error);
        if (!closed) setYearEntries({ env: envKey, entries: json.entries });
      })
      .catch(() => {
        if (!closed) setYearFailed(true);
      });
    return () => {
      closed = true;
    };
  }, [needsYear, envKey, refreshCount, apiFetch]);

  const ownReport = useMemo(() => {
    if (period === 'month') {
      return listReport({
        title: listName,
        period: formatMonth(monthKey),
        entries,
        categories,
        budget,
        forGroceries,
        options,
        formatDate,
      });
    }
    if (yearEntries?.env !== envKey) return null;
    return listYearReport({
      title: listName,
      year,
      entries: yearEntries.entries,
      categories,
      currentMonth,
      monthName: (month) => formatMonth(month).split(' ')[0],
    });
  }, [
    period,
    listName,
    monthKey,
    entries,
    categories,
    budget,
    forGroceries,
    options,
    formatDate,
    formatMonth,
    yearEntries,
    envKey,
    year,
    currentMonth,
  ]);

  const homeReport = homeBudget.report && {
    ...homeBudget.report,
    title: homeName ?? homeBudget.report.title,
  };
  const plain = showsHome ? homeReport : ownReport;
  const report = plain && practice ? { ...plain, title: `${plain.title} · Practice` } : plain;
  const failed = showsHome ? homeBudget.failed : needsYear && yearFailed;
  const canShare =
    report !== null &&
    report.sections.length > 0 &&
    (showsHome || report.spent !== 0 || entries.length > 0);
  const fileName = `HomeKart-${showsHome ? (homeName ?? HOME_NAME) : listName}-${period === 'year' ? year : monthKey}`;

  const switches: Array<[keyof ReportOptions, string]> = showsHome
    ? seesBills
      ? [['bills', 'Show Bills by Name']]
      : []
    : period === 'month'
      ? [
          ['dates', 'Show Dates'],
          ['numbers', 'Number the Rows'],
        ]
      : [];

  return (
    <main className="flex-1 px-2.5 sm:px-3 pt-3 pc:grid pc:grid-cols-[22rem_minmax(0,1fr)] pc:items-start pc:gap-6">
      <div className="space-y-2 mb-3">
        <div className={seesHome ? 'grid grid-cols-[minmax(0,9fr)_minmax(0,5fr)] gap-1.5' : ''}>
          {seesHome && (
            <Choice
              label="Report on"
              options={[
                ['home', homeName ?? HOME_NAME],
                ['list', listLabel],
              ]}
              value={showsHome ? 'home' : 'list'}
              onPick={(value) => onPickHome(value === 'home')}
            />
          )}
          <Choice
            label="Period"
            options={[
              ['month', 'Month'],
              ['year', 'Year'],
            ]}
            value={period}
            onPick={setPeriod}
          />
        </div>
        {!practice && (
          <ReportActions
            report={report}
            canShare={canShare}
            fileName={fileName}
            cardRef={cardRef}
            makeCsv={() => (report ? reportAsCsv(report) : '')}
            switches={switches.map(([key, name]) => ({
              name,
              on: options[key],
              onChange: () => setOption(key),
            }))}
            themeKey={themeKey}
            onSelectTheme={onSelectTheme}
            ui={ui}
            onError={onError}
          />
        )}
      </div>

      {report ? (
        /* Kept narrow on a PC, so the picture still reads well on a phone. */
        <div
          ref={cardRef}
          className={`w-full pc:max-w-md rounded-2xl overflow-hidden ${theme.outerCanvas}`}
        >
          <ReportCard report={report} theme={theme} />
        </div>
      ) : (
        <p role={failed ? 'alert' : undefined} className="py-8 text-center text-xs text-ui-500">
          {failed ? 'Could not load the report. Check your connection.' : 'Loading...'}
        </p>
      )}
    </main>
  );
}
