'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Trash2, ClipboardPaste, Wallet, ListOrdered, BarChart3, ImageDown } from 'lucide-react';
import { parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';
import { ExportTheme } from '@/lib/themes';
import ExportTab from '@/components/ExportTab';
import TrendsTab from '@/components/TrendsTab';
import { TrashModal, BudgetModal, PasteModal } from '@/components/AppModals';

interface Entry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
  created_at?: string;
  deleted_at?: string | null;
}

function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default function HomePage() {
  const [monthKey, setMonthKey] = useState<string>(() => getMaldivesMonthKey());
  const [tab, setTab] = useState<'entries' | 'trends' | 'export'>('entries');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [trashedEntries, setTrashedEntries] = useState<Entry[]>([]);
  const [budget, setBudget] = useState<number>(0);
  const [exportTheme, setExportTheme] = useState<ExportTheme>('emerald');

  const [quickInput, setQuickInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [trashOpen, setTrashOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const [activeRes, trashRes] = await Promise.all([
        fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`, { cache: 'no-store' }),
        fetch('/api/entries?trashed=true', { cache: 'no-store' }),
      ]);
      if (activeRes.ok) {
        const json = await activeRes.json();
        setEntries(json.entries ?? []);
      }
      if (trashRes.ok) {
        const json = await trashRes.json();
        setTrashedEntries(json.entries ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  const fetchBudget = useCallback(async () => {
    const res = await fetch('/api/settings', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      const b = Number(json.monthly_budget) || 0;
      setBudget(b);
      setBudgetInput(b > 0 ? String(b) : '');
    }
  }, []);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  useEffect(() => {
    fetchBudget();
  }, [fetchBudget]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSmartLine(quickInput);
    if (!parsed) return;

    await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month_key: monthKey, items: parsed.items, amount: parsed.amount }),
    });
    setQuickInput('');
    await fetchEntries();
  };

  const handleSoftDelete = async (id: string) => {
    setBusyId(id);
    try {
      await fetch(`/api/entries?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      await fetchEntries();
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (entry: Entry) => {
    setBusyId(entry.id);
    try {
      await fetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entry.id, action: 'restore' }),
      });
      await fetchEntries();
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    setBusyId(id);
    try {
      await fetch(`/api/entries?id=${encodeURIComponent(id)}&permanent=true`, { method: 'DELETE' });
      await fetchEntries();
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async () => {
    setBusyId('ALL');
    try {
      await fetch('/api/entries?emptyTrash=true', { method: 'DELETE' });
      await fetchEntries();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBudget(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthly_budget: Number(budgetInput) || 0 }),
      });
      if (res.ok) {
        const json = await res.json();
        setBudget(Number(json.monthly_budget) || 0);
        setBudgetOpen(false);
      }
    } finally {
      setSavingBudget(false);
    }
  };

  const handleBulkImport = async () => {
    const parsedLines = pasteText
      .split(/\r?\n/)
      .map((line) => parseSmartLine(line.replace(/^[-•*\s]+/, '')))
      .filter((x): x is { items: string; amount: number } => x !== null)
      .map((item) => ({ month_key: monthKey, items: item.items, amount: item.amount }));

    if (parsedLines.length === 0) return;

    await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries: parsedLines }),
    });
    setPasteText('');
    setPasteOpen(false);
    await fetchEntries();
  };

  const totalAmount = entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const budgetPct = budget > 0 ? Math.min(100, Math.round((totalAmount / budget) * 100)) : 0;

  return (
    <div className="min-h-screen flex flex-col max-w-2xl mx-auto bg-slate-100 pb-8">
      <header className="sticky top-0 z-20 bg-emerald-700 text-white px-3 pt-3 pb-2.5 shadow">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold tracking-wide leading-tight">HOMEKART</h1>
            <p className="text-[11px] text-emerald-100">{formatMonthLabel(monthKey)}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="bg-emerald-800 text-white text-xs rounded-lg px-2 py-1.5 border border-emerald-500/50"
            />
            <button
              type="button"
              onClick={() => setPasteOpen(true)}
              className="p-2 rounded-lg bg-emerald-800 hover:bg-emerald-600"
              title="Bulk Paste"
            >
              <ClipboardPaste className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setBudgetOpen(true)}
              className="p-2 rounded-lg bg-emerald-800 hover:bg-emerald-600"
              title="Monthly Budget"
            >
              <Wallet className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTrashOpen(true)}
              className="relative p-2 rounded-lg bg-emerald-800 hover:bg-emerald-600"
              title="Recycle Bin"
            >
              <Trash2 className="w-4 h-4" />
              {trashedEntries.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  {trashedEntries.length}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between bg-emerald-800/70 rounded-xl px-3 py-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-emerald-200">Total Spent</div>
            <div className="text-xl font-black tabular-nums">MVR {totalAmount.toLocaleString()}</div>
          </div>
          {budget > 0 && (
            <div className="text-right w-36">
              <div className="text-[11px] text-emerald-100 tabular-nums">
                {budgetPct}% of {budget.toLocaleString()}
              </div>
              <div className="mt-1 h-1.5 bg-emerald-950/60 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${totalAmount > budget ? 'bg-rose-400' : 'bg-emerald-300'}`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setTab('entries')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'entries' ? 'bg-white text-emerald-800 shadow' : 'bg-emerald-800/60 text-emerald-100'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5" /> Entries
          </button>
          <button
            type="button"
            onClick={() => setTab('trends')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'trends' ? 'bg-white text-emerald-800 shadow' : 'bg-emerald-800/60 text-emerald-100'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" /> Trends
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === 'export' ? 'bg-white text-emerald-800 shadow' : 'bg-emerald-800/60 text-emerald-100'
            }`}
          >
            <ImageDown className="w-3.5 h-3.5" /> Export
          </button>
        </div>
      </header>

      {tab === 'entries' && (
        <main className="flex-1 px-2.5 pt-3 space-y-3">
          <form onSubmit={handleQuickAdd} className="flex gap-2">
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="e.g. Eggs, chicken 210"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 text-sm shadow-sm"
            >
              Add
            </button>
          </form>

          {loading ? (
            <div className="text-center py-8 text-sm text-slate-500">Loading entries...</div>
          ) : entries.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-xl border border-slate-200 text-sm text-slate-500">
              No entries for {formatMonthLabel(monthKey)}.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-sm">
              {entries.map((entry, idx) => (
                <div key={entry.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-bold text-slate-400 w-5 text-center tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-medium text-slate-800 truncate">{entry.items}</span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {entry.amount.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === entry.id}
                      onClick={() => handleSoftDelete(entry.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      title="Move to Recycle Bin"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      )}

      {tab === 'trends' && (
        <main className="flex-1 px-2.5 pt-3">
          <TrendsTab currency="MVR" />
        </main>
      )}

      {tab === 'export' && (
        <ExportTab
          entries={entries}
          monthKey={monthKey}
          totalAmount={totalAmount}
          exportTheme={exportTheme}
          onSelectTheme={setExportTheme}
          formatMonthLabel={formatMonthLabel}
        />
      )}

      <TrashModal
        open={trashOpen}
        entries={trashedEntries}
        busyId={busyId}
        formatMonthLabel={formatMonthLabel}
        onClose={() => setTrashOpen(false)}
        onRestore={handleRestore}
        onPermanentDelete={handlePermanentDelete}
        onEmptyTrash={handleEmptyTrash}
      />
      <BudgetModal
        open={budgetOpen}
        value={budgetInput}
        saving={savingBudget}
        onChange={setBudgetInput}
        onClose={() => setBudgetOpen(false)}
        onSubmit={handleSaveBudget}
      />
      <PasteModal
        open={pasteOpen}
        value={pasteText}
        onChange={setPasteText}
        onClose={() => setPasteOpen(false)}
        onImport={handleBulkImport}
      />
    </div>
  );
}
