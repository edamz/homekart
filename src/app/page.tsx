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
  BarChart3,
  TrendingUp,
  TrendingDown,
  Palette,
} from 'lucide-react';
import { parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';
import { ExportTheme, THEME_CONFIG } from '@/lib/themes';

interface Entry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
  created_at?: string;
  deleted_at?: string | null;
}

function formatMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function formatShortMonth(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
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
  const [tab, setTab] = useState<'log' | 'trends' | 'export'>('log');
  const [exportTheme, setExportTheme] = useState<ExportTheme>('emerald');

  const [quickInput, setQuickInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const quickInputRef = useRef<HTMLInputElement>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItems, setEditItems] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [isReordering, setIsReordering] = useState(false);

  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const [trashEntries, setTrashEntries] = useState<Entry[]>([]);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [trashBusyId, setTrashBusyId] = useState<string | null>(null);

  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  const [trendTotals, setTrendTotals] = useState<
    Record<string, { total: number; count: number }>
  >({});
  const [loadingTrends, setLoadingTrends] = useState(false);

  const [deletedBackup, setDeletedBackup] = useState<{
    entry: Entry;
    index: number;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lastEntriesSigRef = useRef<string>('');
  const lastBudgetRef = useRef<number>(0);
  const lastTrashSigRef = useRef<string>('');
  const exportCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('homekart_export_theme') as ExportTheme | null;
      if (savedTheme && THEME_CONFIG[savedTheme]) {
        setExportTheme(savedTheme);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectTheme = (theme: ExportTheme) => {
    setExportTheme(theme);
    try {
      localStorage.setItem('homekart_export_theme', theme);
    } catch {
      // Ignore storage errors
    }
  };

  const buildEntriesSignature = (list: Entry[]) =>
    list.map((e) => `${e.id}:${e.items}:${Number(e.amount)}`).join('|');

  const fetchBudget = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      const json = await res.json();
      if (res.ok && typeof json.monthly_budget === 'number') {
        lastBudgetRef.current = json.monthly_budget;
        setMonthlyBudget(json.monthly_budget);
      }
    } catch {
      // Ignore silent errors
    }
  }, []);

  const fetchTrash = useCallback(async (forceUpdate = false) => {
    try {
      const res = await fetch('/api/entries?trash=true');
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        const normalized: Entry[] = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        const sig = buildEntriesSignature(normalized);
        if (forceUpdate || sig !== lastTrashSigRef.current) {
          lastTrashSigRef.current = sig;
          setTrashEntries(normalized);
        }
      }
    } catch {
      // Ignore silent errors
    }
  }, []);

  const fetchTrends = useCallback(async (targetMonth: string) => {
    setLoadingTrends(true);
    try {
      const res = await fetch(`/api/trends?month=${encodeURIComponent(targetMonth)}`);
      const json = await res.json();
      if (res.ok && json.totals) {
        setTrendTotals(json.totals);
      }
    } catch {
      // Ignore trend errors
    } finally {
      setLoadingTrends(false);
    }
  }, []);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        const normalized: Entry[] = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        lastEntriesSigRef.current = buildEntriesSignature(normalized);
        setEntries(normalized);
      }
    } catch (e) {
      console.error('Failed to fetch entries', e);
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  const silentRefresh = useCallback(async () => {
    if (editingId || isReordering) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }

    try {
      const [entriesRes, settingsRes, trashRes] = await Promise.all([
        fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`),
        fetch('/api/settings'),
        fetch('/api/entries?trash=true'),
      ]);

      let entriesChanged = false;

      if (entriesRes.ok) {
        const json = await entriesRes.json();
        if (Array.isArray(json.entries)) {
          const normalized: Entry[] = json.entries.map((row: Entry) => ({
            ...row,
            amount: Number(row.amount),
          }));
          const newSig = buildEntriesSignature(normalized);
          if (newSig !== lastEntriesSigRef.current) {
            lastEntriesSigRef.current = newSig;
            setEntries(normalized);
            entriesChanged = true;
          }
        }
      }

      if (settingsRes.ok) {
        const sJson = await settingsRes.json();
        if (
          typeof sJson.monthly_budget === 'number' &&
          sJson.monthly_budget !== lastBudgetRef.current
        ) {
          lastBudgetRef.current = sJson.monthly_budget;
          setMonthlyBudget(sJson.monthly_budget);
        }
      }

      if (trashRes.ok) {
        const tJson = await trashRes.json();
        if (Array.isArray(tJson.entries)) {
          const normalizedTrash: Entry[] = tJson.entries.map((row: Entry) => ({
            ...row,
            amount: Number(row.amount),
          }));
          const newTrashSig = buildEntriesSignature(normalizedTrash);
          if (newTrashSig !== lastTrashSigRef.current) {
            lastTrashSigRef.current = newTrashSig;
            setTrashEntries(normalizedTrash);
          }
        }
      }

      if (entriesChanged) {
        fetchTrends(monthKey);
      }
    } catch {
      // Ignore silent errors
    }
  }, [monthKey, editingId, isReordering, fetchTrends]);

  useEffect(() => {
    fetchEntries();
    fetchBudget();
    fetchTrends(monthKey);
    fetchTrash(true);
  }, [fetchEntries, fetchBudget, fetchTrends, fetchTrash, monthKey]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        silentRefresh();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    const interval = setInterval(silentRefresh, 10000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [silentRefresh]);

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

  useEffect(() => {
    setTrendTotals((prev) => ({
      ...prev,
      [monthKey]: { total: totalAmount, count: entries.length },
    }));
  }, [monthKey, totalAmount, entries.length]);

  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);
  const prevMonthStats = trendTotals[prevMonthKey] || { total: 0, count: 0 };
  const monthDiff = totalAmount - prevMonthStats.total;
  const monthDiffPercent =
    prevMonthStats.total > 0
      ? Math.round((Math.abs(monthDiff) / prevMonthStats.total) * 100)
      : null;

  const last6MonthKeys = useMemo(
    () => [-5, -4, -3, -2, -1, 0].map((offset) => shiftMonthKey(monthKey, offset)),
    [monthKey]
  );

  const maxTrendTotal = useMemo(() => {
    let max = 0;
    for (const k of last6MonthKeys) {
      const val = trendTotals[k]?.total || 0;
      if (val > max) max = val;
    }
    return max;
  }, [last6MonthKeys, trendTotals]);

  const sixMonthAverage = useMemo(() => {
    const activeMonths = last6MonthKeys
      .map((k) => trendTotals[k]?.total || 0)
      .filter((v) => v > 0);
    if (activeMonths.length === 0) return 0;
    return Math.round(
      activeMonths.reduce((a, b) => a + b, 0) / activeMonths.length
    );
  }, [last6MonthKeys, trendTotals]);

  // ===== MISSING SECTION STARTS HERE =====

  const handleQuickAdd = async () => {
    const parsed = parseSmartLine(quickInput);
    if (!parsed) return;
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
      if (res.ok) {
        setQuickInput('');
        await fetchEntries();
        fetchTrends(monthKey);
      }
    } catch (e) {
      console.error('Failed to add entry', e);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/entries?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const removed = entries.find((e) => e.id === id);
        const idx = entries.findIndex((e) => e.id === id);
        if (removed) {
          setDeletedBackup({ entry: removed, index: idx });
          if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
          undoTimerRef.current = setTimeout(() => setDeletedBackup(null), 5000);
        }
        await fetchEntries();
        fetchTrends(monthKey);
        fetchTrash(true);
      }
    } catch (e) {
      console.error('Failed to delete', e);
    }
  };

  const handleUndoDelete = async () => {
    if (!deletedBackup) return;
    const { entry } = deletedBackup;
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
      if (res.ok) {
        setDeletedBackup(null);
        await fetchEntries();
        fetchTrends(monthKey);
      }
    } catch (e) {
      console.error('Failed to undo delete', e);
    }
  };

  const handleRestoreFromTrash = async (id: string) => {
    setTrashBusyId(id);
    try {
      const res = await fetch(`/api/entries?restore=${encodeURIComponent(id)}`, {
        method: 'POST',
      });
      if (res.ok) {
        await fetchTrash(true);
        await fetchEntries();
        fetchTrends(monthKey);
      }
    } catch (e) {
      console.error('Failed to restore', e);
    } finally {
      setTrashBusyId(null);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    setTrashBusyId(id);
    try {
      const res = await fetch(
        `/api/entries?id=${encodeURIComponent(id)}&permanent=true`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        await fetchTrash(true);
      }
    } catch (e) {
      console.error('Failed to permanently delete', e);
    } finally {
      setTrashBusyId(null);
    }
  };

  const startEdit = (entry: Entry) => {
    setEditingId(entry.id);
    setEditItems(entry.items);
    setEditAmount(String(entry.amount));
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditItems('');
    setEditAmount('');
  };

  const saveEdit = async (id: string) => {
    const amount = parseFloat(editAmount);
    if (!editItems.trim() || isNaN(amount)) return;
    try {
      const res = await fetch(`/api/entries?id=${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: editItems.trim(), amount }),
      });
      if (res.ok) {
        cancelEdit();
        await fetchEntries();
        fetchTrends(monthKey);
      }
    } catch (e) {
      console.error('Failed to save edit', e);
    }
  };

  const moveEntry = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= entries.length) return;
    const copy = [...entries];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setEntries(copy);
    setIsReordering(true);
    try {
      await fetch('/api/entries?reorder=true', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: copy.map((e) => e.id) }),
      });
    } catch (e) {
      console.error('Failed to reorder', e);
    } finally {
      setIsReordering(false);
    }
  };

  const handlePasteImport = async () => {
    const lines = pasteText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines
      .map((l) => parseSmartLine(l))
      .filter(Boolean) as { items: string; amount: number }[];
    if (parsed.length === 0) return;
    try {
      await Promise.all(
        parsed.map((p) =>
          fetch('/api/entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              month_key: monthKey,
              items: p.items,
              amount: p.amount,
            }),
          })
        )
      );
      setPasteText('');
      setShowPasteModal(false);
      await fetchEntries();
      fetchTrends(monthKey);
    } catch (e) {
      console.error('Failed to import', e);
    }
  };

  const saveBudget = async () => {
    const value = parseFloat(budgetInput);
    if (isNaN(value) || value < 0) return;
    setSavingBudget(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthly_budget: value }),
      });
      if (res.ok) {
        lastBudgetRef.current = value;
        setMonthlyBudget(value);
        setShowBudgetModal(false);
        setBudgetInput('');
      }
    } catch (e) {
      console.error('Failed to save budget', e);
    } finally {
      setSavingBudget(false);
    }
  };

  const handleExport = async () => {
    if (!exportCardRef.current) return;
    setIsExporting(true);
    try {
      const dataUrl = await toPng(exportCardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `homekart-${monthKey}.png`;
      link.href = dataUrl;
      link.click();
    } catch (e) {
      console.error('Failed to export', e);
    } finally {
      setIsExporting(false);
    }
  };

  const filteredEntries = useMemo(() => {
    if (!searchQuery.trim()) return entries;
    const q = searchQuery.toLowerCase();
    return entries.filter((e) => e.items.toLowerCase().includes(q));
  }, [entries, searchQuery]);

  const budgetRemaining = monthlyBudget - totalAmount;
  const budgetPercent =
    monthlyBudget > 0
      ? Math.min(100, Math.round((totalAmount / monthlyBudget) * 100))
      : 0;

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">HomeKart</h1>
            <p className="text-sm text-neutral-400">{formatMonthLabel(monthKey)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setBudgetInput(String(monthlyBudget || ''));
                setShowBudgetModal(true);
              }}
              className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700"
              aria-label="Set budget"
            >
              <Target className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowTrashModal(true)}
              className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700"
              aria-label="Trash"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Tabs */}
        <nav className="flex gap-1 bg-neutral-900 p-1 rounded-xl">
          {(['log', 'trends', 'export'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition ${
                tab === t
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {t === 'log' && <List className="w-4 h-4" />}
              {t === 'trends' && <BarChart3 className="w-4 h-4" />}
              {t === 'export' && <Share className="w-4 h-4" />}
              <span className="capitalize">{t}</span>
            </button>
          ))}
        </nav>

        {/* Summary */}
        <section className="grid grid-cols-2 gap-4">
          <div className="bg-neutral-900 rounded-xl p-4">
            <p className="text-xs text-neutral-400">Total this month</p>
            <p className="text-2xl font-bold">MVR {totalAmount.toLocaleString()}</p>
          </div>
          <div className="bg-neutral-900 rounded-xl p-4">
            <p className="text-xs text-neutral-400">vs last month</p>
            <p className="text-2xl font-bold flex items-center gap-1">
              {monthDiff >= 0 ? (
                <TrendingUp className="w-5 h-5 text-red-400" />
              ) : (
                <TrendingDown className="w-5 h-5 text-emerald-400" />
              )}
              {monthDiffPercent !== null ? `${monthDiffPercent}%` : '—'}
            </p>
          </div>
        </section>

        {/* Budget */}
        {monthlyBudget > 0 && (
          <section className="bg-neutral-900 rounded-xl p-4">
            <div className="flex justify-between text-xs text-neutral-400 mb-2">
              <span>Budget: MVR {monthlyBudget.toLocaleString()}</span>
              <span>
                {budgetRemaining >= 0
                  ? `MVR ${budgetRemaining.toLocaleString()} left`
                  : `Over by MVR ${Math.abs(budgetRemaining).toLocaleString()}`}
              </span>
            </div>
            <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  budgetPercent >= 100
                    ? 'bg-red-500'
                    : budgetPercent >= 75
                    ? 'bg-yellow-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
          </section>
        )}

        {tab === 'log' && (
          <>
            {/* Quick add */}
            <section className="flex gap-2">
              <input
                ref={quickInputRef}
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleQuickAdd();
                }}
                placeholder="e.g. Rice 5kg 250"
                className="flex-1 bg-neutral-900 rounded-lg px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                onClick={handleQuickAdd}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
              <button
                onClick={() => setShowPasteModal(true)}
                className="px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700"
                aria-label="Paste import"
              >
                <ClipboardPaste className="w-4 h-4" />
              </button>
            </section>

            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search entries..."
                className="w-full bg-neutral-900 rounded-lg pl-9 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {/* Entries */}
            {loading ? (
              <p className="text-center text-neutral-500 py-8">Loading...</p>
            ) : filteredEntries.length === 0 ? (
              <p className="text-center text-neutral-500 py-8">No entries yet.</p>
            ) : (
              <ul className="space-y-2">
                {filteredEntries.map((entry, index) => (
                  <li
                    key={entry.id}
                    className="bg-neutral-900 rounded-lg p-3 flex items-center gap-3"
                  >
                    {editingId === entry.id ? (
                      <>
                        <input
                          value={editItems}
                          onChange={(e) => setEditItems(e.target.value)}
                          className="flex-1 bg-neutral-800 rounded px-2 py-1 text-sm"
                        />
                        <input
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          type="number"
                          className="w-24 bg-neutral-800 rounded px-2 py-1 text-sm"
                        />
                        <button
                          onClick={() => saveEdit(entry.id)}
                          className="p-1 text-emerald-400"
                          aria-label="Save"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={cancelEdit}
                          className="p-1 text-neutral-400"
                          aria-label="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex-1 min-w-0">
                          <p className="truncate text-sm">{entry.items}</p>
                        </div>
                        <span className="text-sm font-medium">
                          MVR {entry.amount.toLocaleString()}
                        </span>
                        <button
                          onClick={() => moveEntry(index, -1)}
                          disabled={index === 0}
                          className="p-1 text-neutral-500 hover:text-neutral-200 disabled:opacity-30"
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => moveEntry(index, 1)}
                          disabled={index === filteredEntries.length - 1}
                          className="p-1 text-neutral-500 hover:text-neutral-200 disabled:opacity-30"
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => startEdit(entry)}
                          className="p-1 text-neutral-500 hover:text-neutral-200"
                          aria-label="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(entry.id)}
                          className="p-1 text-neutral-500 hover:text-red-400"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {/* Undo toast */}
            {deletedBackup && (
              <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-neutral-800 rounded-lg px-4 py-2 flex items-center gap-3 shadow-lg">
                <span className="text-sm">Entry deleted</span>
                <button
                  onClick={handleUndoDelete}
                  className="text-sm text-emerald-400 font-medium flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Undo
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'trends' && (
          <section className="bg-neutral-900 rounded-xl p-4 space-y-4">
            <h2 className="text-sm font-semibold">Last 6 months</h2>
            {loadingTrends ? (
              <p className="text-center text-neutral-500 py-8">Loading trends...</p>
            ) : (
              <div className="space-y-3">
                {last6MonthKeys.map((k) => {
                  const total = trendTotals[k]?.total || 0;
                  const pct = maxTrendTotal > 0 ? (total / maxTrendTotal) * 100 : 0;
                  return (
                    <div key={k} className="space-y-1">
                      <div className="flex justify-between text-xs text-neutral-400">
                        <span>{formatShortMonth(k)}</span>
                        <span>MVR {total.toLocaleString()}</span>
                      </div>
                      <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="pt-2 border-t border-neutral-800 text-xs text-neutral-400">
              6-month average: MVR {sixMonthAverage.toLocaleString()}
            </div>
          </section>
        )}

        {tab === 'export' && (
          <>
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-neutral-400" />
              <div className="flex gap-2">
                {(Object.keys(THEME_CONFIG) as ExportTheme[]).map((theme) => (
                  <button
                    key={theme}
                    onClick={() => handleSelectTheme(theme)}
                    className={`px-3 py-1 rounded-lg text-xs capitalize ${
                      exportTheme === theme
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-800 text-neutral-300'
                    }`}
                  >
                    {theme}
                  </button>
                ))}
              </div>
            </div>

            <div
              ref={exportCardRef}
              className="rounded-2xl p-6 space-y-4"
              style={{
                background: THEME_CONFIG[exportTheme].background,
                color: THEME_CONFIG[exportTheme].foreground,
              }}
            >
              <div className="flex justify-between items-baseline">
                <h3 className="text-lg font-bold">HomeKart</h3>
                <span className="text-sm opacity-70">{formatMonthLabel(monthKey)}</span>
              </div>
              <div>
                <p className="text-xs opacity-70">Total</p>
                <p className="text-3xl font-bold">MVR {totalAmount.toLocaleString()}</p>
              </div>
              <ul className="space-y-1 text-sm">
                {entries.map((e) => (
                  <li key={e.id} className="flex justify-between">
                    <span className="truncate mr-2">{e.items}</span>
                    <span className="font-medium">MVR {e.amount.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleExport}
                disabled={isExporting}
                className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {isExporting ? 'Exporting...' : 'Export as PNG'}
              </button>
              <button
                onClick={fetchEntries}
                className="px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700"
                aria-label="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Paste modal */}
      {showPasteModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 rounded-xl p-4 w-full max-w-md space-y-3">
            <h3 className="font-semibold">Paste items</h3>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={8}
              placeholder="One item per line, e.g. Rice 5kg 250"
              className="w-full bg-neutral-800 rounded-lg p-2 text-sm outline-none"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => {
                  setShowPasteModal(false);
                  setPasteText('');
                }}
                className="px-4 py-2 rounded-lg bg-neutral-800 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handlePasteImport}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-sm font-medium"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trash modal */}
      {showTrashModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 rounded-xl p-4 w-full max-w-md space-y-3 max-h-[80vh] overflow-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold">Trash</h3>
              <button
                onClick={() => setShowTrashModal(false)}
                className="p-1 text-neutral-400"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {trashEntries.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4 text-center">Trash is empty.</p>
            ) : (
              <ul className="space-y-2">
                {trashEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className="bg-neutral-800 rounded-lg p-2 flex items-center gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm">{entry.items}</p>
                      <p className="text-xs text-neutral-400">
                        MVR {entry.amount.toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick
