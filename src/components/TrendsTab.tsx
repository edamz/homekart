'use client';

import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface TrendsTabProps {
  monthKey: string;
  prevMonthKey: string;
  totalAmount: number;
  entriesCount: number;
  prevMonthStats: { total: number; count: number };
  monthDiff: number;
  monthDiffPercent: number | null;
  sixMonthAverage: number;
  last6MonthKeys: string[];
  trendTotals: Record<string, { total: number; count: number }>;
  maxTrendTotal: number;
  loadingTrends: boolean;
  formatMonthLabel: (key: string) => string;
  formatShortMonth: (key: string) => string;
  onSelectMonth: (key: string) => void;
}

export default function TrendsTab({
  monthKey,
  prevMonthKey,
  totalAmount,
  entriesCount,
  prevMonthStats,
  monthDiff,
  monthDiffPercent,
  sixMonthAverage,
  last6MonthKeys,
  trendTotals,
  maxTrendTotal,
  loadingTrends,
  formatMonthLabel,
  formatShortMonth,
  onSelectMonth,
}: TrendsTabProps) {
  return (
    <main className="flex-1 px-3 pt-4 space-y-3.5">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Month-over-Month Comparison
          </h2>
          {loadingTrends && (
            <span className="text-[11px] text-slate-400">Updating...</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
            <span className="text-[11px] font-medium text-slate-500 block">
              {formatMonthLabel(prevMonthKey)}
            </span>
            <span className="text-lg font-extrabold text-slate-700 tabular-nums mt-0.5 block">
              {prevMonthStats.total.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400">
              {prevMonthStats.count} {prevMonthStats.count === 1 ? 'trip' : 'trips'}
            </span>
          </div>

          <div className="bg-emerald-50/70 rounded-lg p-3 border border-emerald-200">
            <span className="text-[11px] font-semibold text-emerald-800 block">
              {formatMonthLabel(monthKey)}
            </span>
            <span className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 block">
              {totalAmount.toLocaleString()}
            </span>
            <span className="text-[11px] text-emerald-700">
              {entriesCount} {entriesCount === 1 ? 'trip' : 'trips'}
            </span>
          </div>
        </div>

        {prevMonthStats.total > 0 ? (
          <div
            className={`mt-3 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between ${
              monthDiff <= 0
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-900 border border-amber-200'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {monthDiff <= 0 ? (
                <TrendingDown className="w-4 h-4 text-emerald-600" />
              ) : (
                <TrendingUp className="w-4 h-4 text-amber-600" />
              )}
              {monthDiff === 0
                ? 'Exact same spend as last month'
                : monthDiff < 0
                ? `${Math.abs(monthDiff).toLocaleString()} less than ${formatShortMonth(
                    prevMonthKey
                  )}`
                : `${monthDiff.toLocaleString()} more than ${formatShortMonth(
                    prevMonthKey
                  )}`}
            </span>
            {monthDiffPercent !== null && monthDiff !== 0 && (
              <span className="tabular-nums font-bold">
                {monthDiff < 0 ? `-${monthDiffPercent}%` : `+${monthDiffPercent}%`}
              </span>
            )}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-400">
            No entries recorded in {formatMonthLabel(prevMonthKey)} yet to compare.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <span className="text-[11px] font-medium text-slate-500 block">
            Avg Per Trip ({formatShortMonth(monthKey)})
          </span>
          <span className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 block">
            {entriesCount > 0
              ? Math.round(totalAmount / entriesCount).toLocaleString()
              : 0}
          </span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
          <span className="text-[11px] font-medium text-slate-500 block">
            6-Month Avg
          </span>
          <span className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 block">
            {sixMonthAverage.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            6-Month Spending Trend
          </h2>
          <span className="text-[11px] text-slate-400">Tap bar to open month</span>
        </div>

        <div className="space-y-2.5">
          {last6MonthKeys.map((k) => {
            const stat = trendTotals[k] || { total: 0, count: 0 };
            const widthPct =
              maxTrendTotal > 0
                ? Math.max(
                    stat.total > 0 ? 6 : 0,
                    Math.round((stat.total / maxTrendTotal) * 100)
                  )
                : 0;
            const isSelected = k === monthKey;

            return (
              <button
                key={k}
                type="button"
                onClick={() => onSelectMonth(k)}
                className={`w-full text-left p-2 rounded-lg border transition active:scale-[0.99] ${
                  isSelected
                    ? 'bg-emerald-50/70 border-emerald-300'
                    : 'bg-slate-50/70 border-slate-100 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span
                    className={`font-bold ${
                      isSelected ? 'text-emerald-800' : 'text-slate-700'
                    }`}
                  >
                    {formatMonthLabel(k)}
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {stat.total.toLocaleString()}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isSelected ? 'bg-emerald-600' : 'bg-slate-700'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </main>
  );
}
