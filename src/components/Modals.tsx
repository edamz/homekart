'use client';

import React from 'react';
import { Trash2, RotateCcw, X } from 'lucide-react';

export interface ModalEntry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
}

interface TrashModalProps {
  open: boolean;
  entries: ModalEntry[];
  busyId: string | null;
  formatMonthLabel: (k: string) => string;
  onClose: () => void;
  onRestore: (entry: ModalEntry) => void;
  onPermanentDelete: (id: string) => void;
  onEmptyTrash: () => void;
}

export function TrashModal({
  open,
  entries,
  busyId,
  formatMonthLabel,
  onClose,
  onRestore,
  onPermanentDelete,
  onEmptyTrash,
}: TrashModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <div className="bg-white w-full max-w-lg rounded-2xl p-4 shadow-2xl max-h-[82vh] flex flex-col">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600" />
            <h2 className="text-base font-bold text-slate-900">
              Recycle Bin ({entries.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onEmptyTrash}
                disabled={busyId === 'ALL'}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200"
              >
                {busyId === 'ALL' ? 'Clearing...' : 'Empty Bin'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-3">
          {entries.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="text-sm font-medium text-slate-500">Recycle Bin is empty</p>
              <p className="text-xs text-slate-400 mt-1">
                Deleted entries appear here so you can restore them anytime.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {entries.map((item) => {
                const busy = busyId === item.id;
                return (
                  <div
                    key={item.id}
                    className="p-2.5 flex items-center justify-between gap-2 bg-white"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-800 truncate">
                        {item.items}
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-2">
                        <span className="font-bold text-slate-600 tabular-nums">
                          {item.amount.toLocaleString()}
                        </span>
                        <span>•</span>
                        <span>{formatMonthLabel(item.month_key)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestore(item)}
                        disabled={busy}
                        className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg active:scale-95 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onPermanentDelete(item.id)}
                        disabled={busy}
                        className="p-1.5 text-slate-400 hover:text-rose-600 border border-slate-200 rounded-lg"
                        title="Delete Forever"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface BudgetModalProps {
  open: boolean;
  value: string;
  saving: boolean;
  onChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function BudgetModal({
  open,
  value,
  saving,
  onChange,
  onClose,
  onSubmit,
}: BudgetModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <form
        onSubmit={onSubmit}
        className="bg-white w-full max-w-lg rounded-2xl p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-bold text-slate-900">Monthly Grocery Budget</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-3">
          Synced across your phone and PC (leave blank or 0 to hide).
        </p>
        <input
          type="number"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. 3000"
          className="w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none focus:border-emerald-600"
        />
        <div className="flex gap-2 mt-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-sm font-semibold shadow"
          >
            {saving ? 'Saving...' : 'Save Budget'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface PasteModalProps {
  open: boolean;
  value: string;
  onChange: (val: string) => void;
  onClose: () => void;
  onImport: () => void;
}

export function PasteModal({
  open,
  value,
  onChange,
  onClose,
  onImport,
}: PasteModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <div className="bg-white w-full max-w-lg rounded-2xl p-4 shadow-2xl">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-bold text-slate-900">Paste from Apple Notes</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-3">
          Paste multiple lines (e.g. <code>Eggs, chicken 210</code>). Each line ending in a
          price will be added automatically.
        </p>
        <textarea
          rows={7}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Apples, banana, noodles 87\nHoney, yoghurt 122\nButter 40`}
          className="w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none focus:border-emerald-600"
        />
        <div className="flex gap-2 mt-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onImport}
            className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold shadow"
          >
            Import Lines
          </button>
        </div>
      </div>
    </div>
  );
}
