'use client';

import { figure } from '@/lib/money';
import React from 'react';
import { X, RotateCcw, Trash2 } from 'lucide-react';

interface TrashEntry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
}

interface TrashModalProps {
  ui: {
    btnPrimary: string;
  };
  trashedEntries: TrashEntry[];
  /** For a short-term budget, which has no monthly totals. */
  isTrip: boolean;
  loadingTrash: boolean;
  trashFilterMonth: string;
  setTrashFilterMonth: (v: string) => void;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (v: string | null) => void;
  confirmEmptyTrash: boolean;
  setConfirmEmptyTrash: (v: boolean) => void;
  formatMonthLabel: (monthKey: string) => string;
  onRestore: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onEmptyTrash: () => void;
  error: string | null;
  onClose: () => void;
}

export default function TrashModal({
  ui,
  trashedEntries,
  isTrip,
  loadingTrash,
  trashFilterMonth,
  setTrashFilterMonth,
  confirmDeleteId,
  setConfirmDeleteId,
  confirmEmptyTrash,
  setConfirmEmptyTrash,
  formatMonthLabel,
  onRestore,
  onPermanentDelete,
  onEmptyTrash,
  error,
  onClose,
}: TrashModalProps) {
  const visible = trashedEntries.filter(
    (e) => trashFilterMonth === 'ALL' || e.month_key === trashFilterMonth
  );

  return (
    <div className="pinned fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <div className="bg-ui-0 w-full max-w-md rounded-2xl p-4 shadow-2xl max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-bold text-ui-900">
            Recycle Bin ({trashedEntries.length})
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ui-400 hover:text-ui-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-ui-500 mb-2">
          {isTrip
            ? 'Deleted items don’t count in this budget.'
            : 'Deleted items are excluded from monthly totals, budgets, and 6-month trends.'}
        </p>

        <div className="flex items-center gap-1.5 mb-2.5">
          <select
            value={trashFilterMonth}
            onChange={(e) => setTrashFilterMonth(e.target.value)}
            className="flex-1 border border-ui-300 rounded-lg px-2.5 py-1.5 text-xs text-ui-700 bg-ui-0"
          >
            <option value="ALL">All Months</option>
            {Array.from(new Set(trashedEntries.map((e) => e.month_key))).map((mk) => (
              <option key={mk} value={mk}>
                {formatMonthLabel(mk)}
              </option>
            ))}
          </select>
          {trashFilterMonth !== 'ALL' && (
            <button
              type="button"
              onClick={() => setTrashFilterMonth('ALL')}
              className="px-2.5 py-1.5 rounded-lg border border-ui-300 text-xs font-medium text-ui-600"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-ui-100 border border-ui-200 rounded-xl">
          {loadingTrash ? (
            <div className="py-8 text-center text-xs text-ui-400">
              Loading deleted items...
            </div>
          ) : visible.length === 0 ? (
            <div className="py-10 text-center text-xs text-ui-400">
              Recycle Bin is empty.
            </div>
          ) : (
            visible.map((item) => (
              <div
                key={item.id}
                className="p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ui-800 break-words">
                    {item.items}
                  </p>
                  <p className="text-[11px] text-ui-400 tabular-nums">
                    {item.month_key} • {figure(item.amount)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestore(item.id)}
                    className={`px-2.5 py-1 rounded-lg ${ui.btnPrimary} text-xs font-semibold flex items-center gap-1`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                  {confirmDeleteId === item.id ? (
                    <button
                      type="button"
                      onClick={() => onPermanentDelete(item.id)}
                      className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                    >
                      Confirm
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="p-1.5 rounded-lg text-ui-400 hover:text-rose-600 dark:hover:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-900/60"
                      title="Delete Forever"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {error && (
          <p role="alert" className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="flex gap-2 mt-3">
          {trashedEntries.length > 0 && (
            confirmEmptyTrash ? (
              <button
                type="button"
                onClick={onEmptyTrash}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-xs font-semibold text-white"
              >
                Confirm Empty Bin
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmEmptyTrash(true)}
                className="flex-1 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800/70 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-900/60"
              >
                Empty Bin
              </button>
            )
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-600 text-white text-sm font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
