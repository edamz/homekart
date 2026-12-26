'use client';

import { useEffect, useMemo, useState } from 'react';
import { homeReport, homeYearReport } from '@/lib/home-report';
import { monthAfter } from '@/lib/home-rules';
import type { Bill, HomeData, YearData } from '@/lib/people-types';
import type { Report, ReportOptions } from '@/lib/report';

type Loaded =
  | { key: string; data: HomeData; next: HomeData | null; bills: Bill[] | null }
  | { key: string; year: YearData };

/** Loads the home budget's report for a month or a year while it is open. */
export function useHomeReport({
  open,
  period,
  monthKey,
  withBills,
  options,
  refreshCount,
  apiFetch,
  formatMonth,
}: {
  open: boolean;
  period: 'month' | 'year';
  monthKey: string;
  /** Whether this person may see which bills there are. */
  withBills: boolean;
  options: ReportOptions;
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  formatMonth: (monthKey: string) => string;
}): { report: Report | null; failed: boolean } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const key = period === 'year' ? monthKey.slice(0, 4) : monthKey;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    const read = async (path: string) => {
      const res = await apiFetch(`/api/${path}`, { cache: 'no-store', signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json;
    };
    const load = async (): Promise<Loaded> => {
      if (key.length === 4) return { key, year: await read(`home/year?year=${key}`) };
      const [data, next, bills] = await Promise.all([
        read(`home?month=${key}`),
        read(`home?month=${monthAfter(key)}`),
        withBills ? read(`bills?month=${key}`) : null,
      ]);
      return { key, data, next, bills: bills?.bills ?? null };
    };
    setFailed(false);
    // An older copy could show figures that have changed since.
    setLoaded(null);
    load()
      .then((result) => {
        if (!signal.aborted) setLoaded(result);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [open, key, withBills, refreshCount, apiFetch]);

  const report = useMemo(() => {
    if (!open || loaded?.key !== key) return null;
    const monthName = (month: string) => formatMonth(month).split(' ')[0];
    return 'year' in loaded
      ? homeYearReport(loaded.year, options, monthName)
      : homeReport({ ...loaded, options, period: formatMonth(key), monthName });
  }, [open, loaded, key, options, formatMonth]);

  return { report, failed };
}
