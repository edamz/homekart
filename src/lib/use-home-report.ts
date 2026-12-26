'use client';

import { useEffect, useState } from 'react';
import { homeReport, type HomeReport } from '@/lib/home-report';

/** Loads the home report for a month while it is open. */
export function useHomeReport({
  open,
  monthKey,
  withBills,
  refreshCount,
  apiFetch,
  formatMonth,
}: {
  open: boolean;
  monthKey: string;
  /** Whether this person may see which bills there are. */
  withBills: boolean;
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  formatMonth: (monthKey: string) => string;
}): { report: HomeReport | null; failed: boolean } {
  const [loaded, setLoaded] = useState<{ month: string; report: HomeReport } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    const read = async (path: string) => {
      const res = await apiFetch(`/api/${path}?month=${monthKey}`, { cache: 'no-store', signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json;
    };
    setFailed(false);
    // An older copy could show figures that have changed since.
    setLoaded(null);
    Promise.all([read('home'), withBills ? read('bills') : null])
      .then(([data, bills]) => {
        if (signal.aborted) return;
        const report = homeReport(
          data,
          bills?.bills ?? null,
          (key) => formatMonth(key).split(' ')[0]
        );
        setLoaded({ month: monthKey, report });
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [open, monthKey, withBills, refreshCount, apiFetch, formatMonth]);

  return { report: loaded?.month === monthKey ? loaded.report : null, failed };
}
