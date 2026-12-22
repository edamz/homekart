'use client';

import React, { useState } from 'react';

export interface EntryItem {
  id: string;
  title: string;
  amount: number;
  category?: string;
  created_at: string;
  deleted_at?: string | null;
}

interface RecycleBinModalProps {
  open: boolean;
  onClose: () => void;
  deletedEntries: EntryItem[];
  onRestore: (id: string) => Promise<void>;
  currency?: string;
}

export function RecycleBinModal({
  open,
  onClose,
  deletedEntries,
  onRestore,
  currency = 'MVR',
}: RecycleBinModalProps) {
  const [restoringId, setRestoringId] = useState<string | null>(null);

  if (!open) return null;

  const handleRestore = async (id: string) => {
    setRestoringId(id);
    try {
      await onRestore(id);
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Recycle Bin</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-medium"
          >
            Close
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-5 space-y-3">
          {deletedEntries.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-8">
              Recycle Bin is empty.
            </p>
          ) : (
            deletedEntries.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500">
                    {currency} {Number(item.amount).toFixed(2)}
                    {item.category ? ` • ${item.category}` : ''}
                  </p>
                </div>
                <button
                  disabled={restoringId === item.id}
                  onClick={() => handleRestore(item.id)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {restoringId === item.id ? 'Restoring...' : 'Restore'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

interface BudgetModalProps {
  open: boolean;
  onClose: () => void;
  currentBudget: number;
  onSave: (budget: number) => void;
  currency?: string;
}

export function BudgetModal({
  open,
  onClose,
  currentBudget,
  onSave,
  currency = 'MVR',
}: BudgetModalProps) {
  const [value, setValue] = useState(String(currentBudget));

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(value);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onSave(parsed);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-white shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Monthly Budget</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-medium"
          >
            Close
          </button>
        </div>

        <div className="p-5 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Budget Limit ({currency})
            <input
              type="number"
              step="0.01"
              min="0"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              required
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              Save Budget
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

interface BulkPasteModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (items: Array<{ title: string; amount: number; category: string }>) => Promise<void>;
}

export function BulkPasteModal({ open, onClose, onImport }: BulkPasteModalProps) {
  const [rawText, setRawText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const parseLines = (text: string) => {
    return text
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*\s]+/, '').trim())
      .filter(Boolean)
      .map((line) => {
        // Supports formats like "Milk 35", "Milk - 35.50", "Eggs: 120"
        const match = line.match(/^(.*?)[\s:-]+(\d+(?:\.\d{1,2})?)\s*$/);
        if (match) {
          return {
            title: match[1].trim(),
            amount: parseFloat(match[2]),
            category: 'General',
          };
        }
        return {
          title: line,
          amount: 0,
          category: 'General',
        };
      });
  };

  const handleImport = async () => {
    const items = parseLines(rawText);
    if (items.length === 0) return;
    setSubmitting(true);
    try {
      await onImport(items);
      setRawText('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Apple Notes Bulk Paste</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-medium"
          >
            Close
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-500">
            Paste one item per line (e.g., <code>Milk 35</code> or <code>- Rice - 120.50</code>).
            Timestamps will be staggered automatically to preserve list order.
          </p>
          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={"Milk 35\nEggs 65\nBread 18.50"}
            className="w-full rounded-lg border border-slate-300 p-3 text-sm font-mono focus:border-emerald-500 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || !rawText.trim()}
              onClick={handleImport}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Importing...' : 'Import Items'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
