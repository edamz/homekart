'use client';

import React, { useEffect, useState } from 'react';

export interface MonthlyTrend {
  month: string; // YYYY-MM
  label: string;
  total: number;
  count: number;
}

interface TrendsResponse {
  months: MonthlyTrend[];
  currentMonthTotal: number;
  previousMonthTotal: number;
  momDelta: number;
  momPercent: number | null;
}

export default function TrendsTab({ currency = 'MVR' }: { currency?: string }) {
  const [data, setData] = useState<TrendsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadTrends() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/trends', { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load trends');
        const json: TrendsResponse = await res.json();
        if (active) setData(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Error loading trends');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadTrends();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="p-6 text-center text-sm text-slate-500">
        Loading 6-month spending trends...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
        {error || 'Unable to load trend data.'}
      </div>
    );
  }

  const maxTotal = Math.max(...data.months.map((m) => m.total), 1);
  const isUp = data.momDelta > 0;
  const isDown = data.momDelta < 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">This Month</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {currency} {data.currentMonthTotal.toFixed(2)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Last Month</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {currency} {data.previousMonthTotal.toFixed(2)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Month-over-Month</p>
          <p
            className={`mt-1 text-2xl font-bold ${
              isUp ? 'text-rose-600' : isDown ? 'text-emerald-600' : 'text-slate-700'
            }`}
          >
            {data.momDelta >= 0 ? '+' : ''}
            {currency} {data.momDelta.toFixed(2)}
          </p>
          {data.momPercent !== null && (
            <p className="text-xs text-slate-500 mt-0.5">
              {data.momPercent >= 0 ? '+' : ''}
              {data.momPercent.toFixed(1)}% vs previous month
            </p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-800 mb-4">6-Month Spending Trend</h3>
        <div className="space-y-3">
          {data.months.map((m) => {
            const widthPct = Math.round((m.total / maxTotal) * 100);
            return (
              <div key={m.month} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{m.label}</span>
                  <span className="text-slate-600">
                    {currency} {m.total.toFixed(2)}{' '}
                    <span className="text-slate-400">({m.count} items)</span>
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
