'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, MoreHorizontal, Share, Sheet } from 'lucide-react';
import { toPng } from 'html-to-image';
import ReportCard from '@/components/ReportCard';
import { listReport, listYearReport, type ReportEntry } from '@/lib/list-report';
import { reportAsCsv, reportAsText, type ReportOptions } from '@/lib/report';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { useHomeReport } from '@/lib/use-home-report';
import { useTouch } from '@/lib/use-wide';

const OPTIONS_KEY = 'homekart_report_options';
const DEFAULT_OPTIONS: ReportOptions = { dates: true, numbers: false, bills: true };

/** Saves a file wherever the browser is set to. */
function saveFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.download = file.name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Opens a phone's share sheet. With only the file in it, iPhones offer Save Image. */
async function shareFile(file: File) {
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
  else saveFile(file);
}

function Choice<T extends string>({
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
      className="grid grid-cols-2 gap-1 rounded-xl bg-ui-200 p-1"
    >
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onPick(key)}
          className={`truncate rounded-lg px-2 py-1.5 text-xs font-semibold ${
            key === value ? 'bg-ui-0 text-ui-900 shadow-sm' : 'text-ui-600'
          }`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

const plainButton =
  'shrink-0 h-11 px-1.5 min-[380px]:px-2.5 rounded-xl border border-ui-300 bg-ui-0 text-[11px] min-[380px]:text-xs font-semibold text-ui-700 whitespace-nowrap hover:bg-ui-50 disabled:opacity-40 flex items-center justify-center gap-1';

/** The home budget or one list, for a month or a year, to look at and share. */
export default function ReportTab({
  home,
  onPickHome,
  seesHome,
  seesBills,
  listName,
  listLabel,
  envKey,
  monthKey,
  currentMonth,
  entries,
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
  /** Shows the home budget instead of the open list. */
  home: boolean;
  onPickHome: (home: boolean) => void;
  seesHome: boolean;
  seesBills: boolean;
  listName: string;
  /** What the open list is called in the switch. */
  listLabel: string;
  envKey: string;
  monthKey: string;
  currentMonth: string;
  /** The open month's. */
  entries: ReportEntry[];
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
  const [showOptions, setShowOptions] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const onPhone = useTouch();
  const ImageIcon = onPhone ? Share : Download;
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
      currentMonth,
      monthName: (month) => formatMonth(month).split(' ')[0],
    });
  }, [
    period,
    listName,
    monthKey,
    entries,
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

  const report = showsHome ? homeBudget.report : ownReport;
  const failed = showsHome ? homeBudget.failed : needsYear && yearFailed;
  const canShare =
    report !== null &&
    report.sections.length > 0 &&
    (showsHome || report.spent !== 0 || entries.length > 0);
  const fileName = `HomeKart-${showsHome ? 'Home' : listName}-${period === 'year' ? year : monthKey}`;

  const copy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(reportAsText(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('Could not copy to clipboard.');
    }
  };
  const send = async (makeFile: () => Promise<File>, direct: boolean, problem: string) => {
    if (!report) return;
    setBusy(true);
    onError(null);
    try {
      const file = await makeFile();
      if (direct) saveFile(file);
      else await shareFile(file);
    } catch (err) {
      // Closing the share sheet isn't a problem.
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        console.error('Sharing the report failed', err);
        onError(problem);
      }
    } finally {
      setBusy(false);
    }
  };
  const sendImage = (direct: boolean) =>
    send(
      async () => {
        if (!cardRef.current) throw new Error('No report');
        const image = await fetch(await toPng(cardRef.current, { pixelRatio: 3 }));
        return new File([await image.blob()], `${fileName}.png`, { type: 'image/png' });
      },
      direct,
      'Could not make the picture.'
    );
  const sendSheet = () =>
    send(
      // The mark at the start tells Excel how to read names with accents.
      async () =>
        new File([report ? `\uFEFF${reportAsCsv(report)}` : ''], `${fileName}.csv`, {
          type: 'text/csv',
        }),
      !onPhone,
      'Could not make the spreadsheet.'
    );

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
        {seesHome && (
          <Choice
            label="Report on"
            options={[
              ['home', 'Home Budget'],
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
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => sendImage(!onPhone)}
            disabled={busy || !canShare}
            className={`flex-1 min-w-0 h-11 px-1.5 rounded-xl ${ui.btnPrimary} disabled:opacity-50 text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-1.5`}
          >
            <ImageIcon className="shrink-0 w-3.5 h-3.5 max-[379px]:hidden" />
            {onPhone ? 'Share Image' : 'Save Image'}
          </button>
          <button type="button" onClick={copy} disabled={!canShare} className={plainButton}>
            <Copy className="shrink-0 w-3 h-3 max-[379px]:hidden pc:hidden" />
            {copied ? 'Copied' : 'Copy Text'}
          </button>
          <button
            type="button"
            onClick={sendSheet}
            disabled={busy || !canShare}
            className={plainButton}
          >
            <Sheet className="shrink-0 w-3 h-3 max-[379px]:hidden pc:hidden" />
            Spreadsheet
          </button>
          <button
            type="button"
            aria-label="Report Options"
            aria-expanded={showOptions}
            onClick={() => setShowOptions((shown) => !shown)}
            className={`${plainButton} ${showOptions ? '!bg-ui-200' : ''}`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
        {showOptions && (
          <section
            aria-label="Report Options"
            className="rounded-xl border border-ui-200 bg-ui-0 px-3 py-2 shadow-sm"
          >
            <div role="group" aria-label="Style" className="grid grid-cols-4 gap-1">
              {(Object.keys(REPORT_THEMES) as ReportThemeKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === themeKey}
                  onClick={() => onSelectTheme(key)}
                  className={`min-w-0 h-9 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 ${
                    key === themeKey
                      ? 'border-ui-500 bg-ui-100 text-ui-900'
                      : 'border-transparent text-ui-600'
                  }`}
                >
                  <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${REPORT_THEMES[key].dot}`} />
                  <span className="truncate">{REPORT_THEMES[key].name}</span>
                </button>
              ))}
            </div>
            {onPhone && /Android/.test(navigator.userAgent) && (
              <button
                type="button"
                onClick={() => sendImage(true)}
                disabled={busy || !canShare}
                className="w-full min-h-10 flex items-center justify-between gap-3 text-xs font-semibold text-ui-700 disabled:opacity-40"
              >
                Save Image to Phone
                <Download className="w-4 h-4" />
              </button>
            )}
            {switches.map(([key, name]) => (
              <button
                key={key}
                type="button"
                role="switch"
                aria-checked={options[key]}
                onClick={() => setOption(key)}
                className="w-full min-h-10 flex items-center justify-between gap-3 text-xs font-semibold text-ui-700"
              >
                {name}
                <span
                  className={`relative w-10 h-6 rounded-full transition ${
                    options[key] ? ui.toggleOn : 'bg-ui-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                      options[key] ? 'left-5' : 'left-1'
                    }`}
                  />
                </span>
              </button>
            ))}
          </section>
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
