'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { toPng } from 'html-to-image';
import {
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  Share,
  ClipboardPaste,
  FileSpreadsheet,
  List,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Search,
  Target,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from 'lucide-react';
import { parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';

interface Entry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
  created_at?: string;
}

function formatMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export default function HomeKartApp() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [monthKey, setMonthKey] = useState<string>(getMaldivesMonthKey);
  const [tab, setTab] = useState<'log' | 'export'>('log');

  // Entry & Search state
  const [quickInput, setQuickInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const quickInputRef = useRef<HTMLInputElement>(null);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItems, setEditItems] = useState('');
  const [editAmount, setEditAmount] = useState('');

  // Modals & UI state
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  // Monthly Budget state (persisted in localStorage)
  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  // Undo Delete Toast state
  const [deletedBackup, setDeletedBackup] = useState<{
    entry: Entry;
    index: number;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const exportCardRef = useRef<HTMLDivElement>(null);

  // Load saved monthly budget from localStorage
  useEffect(() => {
    try {
      const savedBudget = localStorage.getItem('homekart_monthly_budget');
      if (savedBudget) {
        const parsed = Number(savedBudget);
        if (!isNaN(parsed) && parsed > 0) setMonthlyBudget(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        setEntries(
          json.entries.map((row: Entry) => ({ ...row, amount: Number(row.amount) }))
        );
      }
    } catch (e) {
      console.error('Failed to fetch entries', e);
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  const silentRefresh = useCallback(async () => {
    if (editingId) return;
    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        setEntries(
          json.entries.map((row: Entry) => ({ ...row, amount: Number(row.amount) }))
        );
      }
    } catch {
      // Ignore silent background errors
    }
  }, [monthKey, editingId]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        silentRefresh();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    const interval = setInterval(silentRefresh, 15000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [silentRefresh]);

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.items.toLowerCase().includes(q));
  }, [entries, searchQuery]);

  const filteredTotal = useMemo(
    () => filteredEntries.reduce((sum, item) => sum + item.amount, 0),
    [filteredEntries]
  );

  const frequentStaples = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const entry of entries) {
      const parts = entry.items
        .split(/[,&+/]/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 22);
      for (const part of parts) {
        const key = part.toLowerCase();
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, {
            label: part.charAt(0).toUpperCase() + part.slice(1),
            count: 1,
          });
        }
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((item) => item.label);
  }, [entries]);

  const handleStapleTap = (staple: string) => {
    const current = quickInput.trim();
    if (!current) {
      setQuickInput(`${staple} `);
    } else if (/^\d+(\.\d+)?$/.test(current)) {
      setQuickInput(`${staple} ${current}`);
    } else {
      setQuickInput(`${current.replace(/,\s*$/, '')}, ${staple} `);
    }
    quickInputRef.current?.focus();
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSmartLine(quickInput);
    if (!parsed) return;

    setQuickInput('');
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month_key: monthKey,
          items: parsed.items,
          amount: parsed.amount,
        }),
      });
      const json = await res.json();
      if (res.ok && json.entry) {
        setEntries((prev) => [
          ...prev,
          { ...json.entry, amount: Number(json.entry.amount) },
        ]);
      }
    } catch (err) {
      console.error('Add failed', err);
    }
  };

  const handleBulkPaste = async () => {
    const lines = pasteText.split('\n');
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month_key: monthKey,
          lines,
        }),
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        setEntries((prev) => [
          ...prev,
          ...json.entries.map((row: Entry) => ({
            ...row,
            amount: Number(row.amount),
          })),
        ]);
      }
    } catch (err) {
      console.error('Bulk paste failed', err);
    }
    setPasteText('');
    setShowPasteModal(false);
  };

  const startEdit = (entry: Entry) => {
    setEditingId(entry.id);
    setEditItems(entry.items);
    setEditAmount(String(entry.amount));
  };

  const saveEdit = async (id: string) => {
    const num = parseFloat(editAmount);
    if (!editItems.trim() || isNaN(num)) return;

    try {
      const res = await fetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, items: editItems.trim(), amount: num }),
      });
      if (res.ok) {
        setEntries((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, items: editItems.trim(), amount: num } : item
          )
        );
        setEditingId(null);
      }
    } catch (err) {
      console.error('Edit failed', err);
    }
  };

  const moveEntry = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= entries.length) return;

    const currentEntry = entries[index];
    const targetEntry = entries[targetIndex];

    const updated = [...entries];
    updated[index] = {
      ...currentEntry,
      items: targetEntry.items,
      amount: targetEntry.amount,
    };
    updated[targetIndex] = {
      ...targetEntry,
      items: currentEntry.items,
      amount: currentEntry.amount,
    };
    setEntries(updated);

    try {
      await Promise.all([
        fetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: currentEntry.id,
            items: targetEntry.items,
            amount: targetEntry.amount,
          }),
        }),
        fetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: targetEntry.id,
            items: currentEntry.items,
            amount: currentEntry.amount,
          }),
        }),
      ]);
    } catch (err) {
      console.error('Reorder failed', err);
      fetchEntries();
    }
  };

  const deleteEntryWithUndo = async (entry: Entry, index: number) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

    setEntries((prev) => prev.filter((item) => item.id !== entry.id));
    if (editingId === entry.id) setEditingId(null);
    setDeletedBackup({ entry, index });

    undoTimerRef.current = setTimeout(() => {
      setDeletedBackup(null);
    }, 5000);

    try {
      await fetch(`/api/entries?id=${encodeURIComponent(entry.id)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      console.error('Delete failed', err);
    }
  };

  const handleUndoDelete = async () => {
    if (!deletedBackup) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

    const { entry } = deletedBackup;
    setDeletedBackup(null);

    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month_key: entry.month_key,
          items: entry.items,
          amount: entry.amount,
        }),
      });
      const json = await res.json();
      if (res.ok && json.entry) {
        setEntries((prev) => [
          ...prev,
          { ...json.entry, amount: Number(json.entry.amount) },
        ]);
      }
    } catch (err) {
      console.error('Undo failed', err);
    }
  };

  const saveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(budgetInput);
    if (!isNaN(val) && val > 0) {
      setMonthlyBudget(val);
      localStorage.setItem('homekart_monthly_budget', String(val));
    } else {
      setMonthlyBudget(0);
      localStorage.removeItem('homekart_monthly_budget');
    }
    setShowBudgetModal(false);
  };

  const handleShareOrDownloadImage = async () => {
    if (!exportCardRef.current) return;
    setIsExporting(true);

    try {
      const dataUrl = await toPng(exportCardRef.current, {
        pixelRatio: 3,
        backgroundColor: '#ffffff',
      });

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const fileName = `HomeKart-${monthKey}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `HomeKart — ${formatMonthLabel(monthKey)}`,
        });
      } else {
        const link = document.createElement('a');
        link.download = fileName;
        link.href = dataUrl;
        link.click();
      }
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const budgetPercent =
    monthlyBudget > 0 ? Math.min(100, Math.round((totalAmount / monthlyBudget) * 100)) : 0;
  const budgetRemaining = monthlyBudget - totalAmount;

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col bg-slate-50 pb-24 shadow-xl">
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-slate-900 text-white px-4 pt-4 pb-3 shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-wider text-emerald-400">
                HOMEKART
              </h1>
              <button
                type="button"
                onClick={fetchEntries}
                className="text-slate-400 hover:text-emerald-400 transition"
                title="Refresh entries"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setBudgetInput(monthlyBudget > 0 ? String(monthlyBudget) : '');
                  setShowBudgetModal(true);
                }}
                className="text-slate-400 hover:text-emerald-400 transition"
                title="Set Monthly Budget"
              >
                <Target className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* One-Tap Month Switcher (< Month >) */}
            <div className="flex items-center gap-1 mt-1">
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 transition"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value)}
                className="bg-transparent text-xs text-slate-200 font-semibold focus:outline-none px-1"
              />
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 transition"
                aria-label="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
              Monthly Total
            </span>
            <span className="text-xl font-bold tabular-nums text-white">
              {totalAmount.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Optional Monthly Budget Progress Bar */}
        {monthlyBudget > 0 && (
          <div className="mt-2.5 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400">
                Budget: <strong className="text-slate-200">{monthlyBudget.toLocaleString()}</strong>
              </span>
              <span
                className={
                  budgetRemaining < 0
                    ? 'text-rose-400 font-semibold'
                    : 'text-emerald-400 font-semibold'
                }
              >
                {budgetRemaining >= 0
                  ? `${budgetRemaining.toLocaleString()} left`
                  : `${Math.abs(budgetRemaining).toLocaleString()} over`}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  budgetPercent >= 100
                    ? 'bg-rose-500'
                    : budgetPercent >= 80
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-2 mt-3 bg-slate-800 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition ${
              tab === 'log'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Entries ({entries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition ${
              tab === 'export'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Month-End Photo
          </button>
        </div>
      </header>

      {/* TAB 1: Compact Entry, Search, Staples & List */}
      {tab === 'log' && (
        <main className="flex-1 px-3 pt-3">
          {/* Compact Smart Input */}
          <form onSubmit={handleQuickAdd} className="flex gap-1.5 mb-2">
            <input
              ref={quickInputRef}
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="e.g. Eggs, chicken 210"
              className="min-w-0 flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 shadow-sm"
            />
            <button
              type="submit"
              disabled={!parseSmartLine(quickInput)}
              className="shrink-0 bg-emerald-600 disabled:bg-slate-300 text-white px-3.5 rounded-lg font-semibold flex items-center justify-center shadow-sm active:scale-95 transition"
              aria-label="Add item"
            >
              <Plus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="shrink-0 bg-slate-200 hover:bg-slate-300 text-slate-700 px-3 rounded-lg flex items-center justify-center transition"
              title="Paste from Apple Notes"
            >
              <ClipboardPaste className="w-4 h-4" />
            </button>
          </form>

          {/* Quick-Tap Frequent Staples */}
          {frequentStaples.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-1 no-scrollbar">
              {frequentStaples.map((staple) => (
                <button
                  key={staple}
                  type="button"
                  onClick={() => handleStapleTap(staple)}
                  className="shrink-0 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-medium px-2.5 py-1 rounded-full active:scale-95 transition"
                >
                  + {staple}
                </button>
              ))}
            </div>
          )}

          {/* Instant Item Search Bar */}
          {entries.length > 0 && (
            <div className="relative mb-2.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search items (e.g. chicken, eggs)..."
                className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-8 py-1.5 text-base text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Search Filter Summary Banner */}
          {searchQuery.trim() !== '' && (
            <div className="mb-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between text-xs">
              <span className="text-amber-900">
                Found <strong>{filteredEntries.length}</strong>{' '}
                {filteredEntries.length === 1 ? 'trip' : 'trips'}
              </span>
              <span className="font-bold text-amber-950 tabular-nums">
                Subtotal: {filteredTotal.toLocaleString()}
              </span>
            </div>
          )}

          {loading ? (
            <div className="text-center py-12 text-xs text-slate-400">
              Loading entries...
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-14 px-4 bg-white rounded-xl border border-dashed border-slate-300">
              <p className="text-sm font-medium text-slate-600">
                No entries for {formatMonthLabel(monthKey)}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Type items followed by the price above, or add via your iPhone Shortcut.
              </p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="text-center py-10 px-4 bg-white rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500">
                No items matching &ldquo;{searchQuery}&rdquo;
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden">
              {filteredEntries.map((entry) => {
                const realIndex = entries.findIndex((e) => e.id === entry.id);
                const isSearching = searchQuery.trim() !== '';

                return (
                  <div
                    key={entry.id}
                    className={`p-2.5 flex items-start gap-2 ${
                      editingId === entry.id ? 'bg-emerald-50/60' : ''
                    }`}
                  >
                    <span className="w-6 shrink-0 pt-1 text-center text-xs font-bold text-slate-400 tabular-nums">
                      {realIndex + 1}
                    </span>

                    {editingId === entry.id ? (
                      <div className="min-w-0 flex-1 flex flex-col gap-2">
                        <input
                          type="text"
                          value={editItems}
                          onChange={(e) => setEditItems(e.target.value)}
                          placeholder="Items"
                          className="w-full min-w-0 bg-white border border-emerald-500 rounded-md px-2.5 py-1.5 text-base text-slate-900 focus:outline-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            placeholder="Amount"
                            className="w-24 min-w-0 bg-white border border-emerald-500 rounded-md px-2 py-1.5 text-base font-semibold text-slate-900 tabular-nums focus:outline-none"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            {!isSearching && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => moveEntry(realIndex, -1)}
                                  disabled={realIndex === 0}
                                  className="p-1.5 bg-white border border-slate-300 disabled:opacity-30 text-slate-600 rounded-md active:scale-95"
                                  title="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveEntry(realIndex, 1)}
                                  disabled={realIndex === entries.length - 1}
                                  className="p-1.5 bg-white border border-slate-300 disabled:opacity-30 text-slate-600 rounded-md active:scale-95"
                                  title="Move down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => saveEdit(entry.id)}
                              className="flex items-center gap-1 bg-emerald-600 text-white px-2.5 py-1.5 rounded-md text-xs font-semibold shadow-sm active:scale-95"
                              aria-label="Save"
                            >
                              <Check className="w-4 h-4" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1.5 bg-white border border-slate-300 text-slate-600 rounded-md active:scale-95"
                              aria-label="Cancel"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div
                          onClick={() => startEdit(entry)}
                          className="min-w-0 flex-1 pt-0.5 text-sm text-slate-800 leading-snug break-words cursor-pointer"
                        >
                          {entry.items}
                        </div>
                        <div
                          onClick={() => startEdit(entry)}
                          className="shrink-0 pt-0.5 text-sm font-bold text-slate-900 tabular-nums cursor-pointer"
                        >
                          {entry.amount.toLocaleString()}
                        </div>
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="shrink-0 p-1.5 text-slate-400 hover:text-slate-600"
                          aria-label="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEntryWithUndo(entry, realIndex)}
                          className="shrink-0 p-1.5 text-slate-400 hover:text-rose-600"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* TAB 2: High-Contrast Month-End Photo Export */}
      {tab === 'export' && (
        <main className="flex-1 px-3 pt-4">
          <button
            type="button"
            onClick={handleShareOrDownloadImage}
            disabled={isExporting || entries.length === 0}
            className="w-full mb-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold py-3 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition"
          >
            <Share className="w-4 h-4" />
            {isExporting ? 'Generating Image...' : 'Save to iPhone Photos / Share'}
          </button>

          <div
            ref={exportCardRef}
            className="bg-white border-2 border-slate-900 shadow-lg overflow-hidden"
          >
            <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b-2 border-emerald-500">
              <div className="text-base font-black tracking-widest text-emerald-400">
                HOMEKART
              </div>
              <div className="text-xs font-semibold text-slate-200 text-right">
                {formatMonthLabel(monthKey)}
              </div>
            </div>

            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-emerald-700 text-white font-bold uppercase tracking-wider text-[11px]">
                  <th className="border-b border-r border-slate-300 py-2 px-2 text-center w-9">
                    #
                  </th>
                  <th className="border-b border-r border-slate-300 py-2 px-2.5 text-left">
                    Items
                  </th>
                  <th className="border-b border-slate-300 py-2 px-2.5 text-right w-20">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, index) => (
                  <tr
                    key={entry.id}
                    className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}
                  >
                    <td className="border-b border-r border-slate-300 py-1.5 px-2 text-center font-semibold text-slate-600 tabular-nums">
                      {index + 1}
                    </td>
                    <td className="border-b border-r border-slate-300 py-1.5 px-2.5 text-slate-900 font-medium leading-snug">
                      {entry.items}
                    </td>
                    <td className="border-b border-slate-300 py-1.5 px-2.5 text-right font-semibold text-slate-900 tabular-nums">
                      {entry.amount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-extrabold text-sm">
                  <td
                    colSpan={2}
                    className="py-2.5 px-3 text-left tracking-wide uppercase text-emerald-400"
                  >
                    Total
                  </td>
                  <td className="py-2.5 px-2.5 text-right tabular-nums text-white">
                    {totalAmount.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </main>
      )}

      {/* 5-Second Undo Delete Toast */}
      {deletedBackup && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center justify-between gap-3 border border-slate-700">
          <span className="text-xs truncate">
            Deleted <strong>{deletedBackup.entry.items}</strong>
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="shrink-0 flex items-center gap-1 bg-emerald-500 text-slate-950 font-bold text-xs px-3 py-1.5 rounded-lg active:scale-95 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </button>
        </div>
      )}

      {/* Monthly Budget Modal */}
      {showBudgetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-slate-900">
                Monthly Grocery Budget
              </h2>
              <button
                type="button"
                onClick={() => setShowBudgetModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Set a monthly target to track remaining balance in the header (leave
              blank or 0 to hide).
            </p>
            <form onSubmit={saveBudget}>
              <input
                type="number"
                inputMode="decimal"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                placeholder="e.g. 3000"
                className="w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none focus:border-emerald-600"
              />
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setShowBudgetModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold shadow"
                >
                  Save Budget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Paste Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-slate-900">
                Paste from Apple Notes
              </h2>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Paste multiple lines (e.g. <code>Eggs, chicken 210</code>). Each line
              ending in a price will be added automatically.
            </p>
            <textarea
              rows={7}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`Apples, banana, noodles 87\nHoney, yoghurt 122\nButter 40`}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none focus:border-emerald-600"
            />
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkPaste}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold shadow"
              >
                Import Lines
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
