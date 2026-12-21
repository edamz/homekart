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
} from 'lucide-react';
import { parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';

interface Entry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
  created_at?: string;
}

interface MonthSummary {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  total: number;
  count: number;
}

type ExportThemeKey = 'emerald' | 'classic' | 'midnight' | 'receipt';

interface ExportThemeConfig {
  label: string;
  dotColor: string;
  bgHex: string;
  outerCanvasClass: string;
  cardClass: string;
  headerClass: string;
  brandClass: string;
  monthClass: string;
  theadRowClass: string;
  thClass: string;
  rowEvenClass: string;
  rowOddClass: string;
  tdClass: string;
  tdIndexClass: string;
  tdItemClass: string;
  tdAmountClass: string;
  tfootRowClass: string;
  tfootLabelClass: string;
  tfootValueClass: string;
}

const EXPORT_THEMES: Record<ExportThemeKey, ExportThemeConfig> = {
  emerald: {
    label: 'Emerald',
    dotColor: '#10b981',
    bgHex: '#e2e8f0',
    outerCanvasClass: 'w-full bg-slate-200 p-2.5 sm:p-3 rounded-2xl',
    cardClass: 'w-full bg-white border-2 border-slate-900 rounded-xl shadow-lg overflow-hidden',
    headerClass:
      'bg-slate-900 text-white px-3.5 py-3 flex items-center justify-between border-b-2 border-emerald-500',
    brandClass: 'text-base font-black tracking-widest text-emerald-400',
    monthClass: 'text-xs font-semibold text-slate-200 text-right',
    theadRowClass:
      'bg-emerald-700 text-white font-bold uppercase tracking-wider text-[11px]',
    thClass: 'border-b border-emerald-600',
    rowEvenClass: 'bg-white',
    rowOddClass: 'bg-slate-50',
    tdClass: 'border-b border-slate-200',
    tdIndexClass: 'text-slate-500 border-r border-slate-200',
    tdItemClass: 'text-slate-900 border-r border-slate-200',
    tdAmountClass: 'text-slate-900',
    tfootRowClass: 'bg-slate-900 text-white font-extrabold text-sm',
    tfootLabelClass: 'tracking-wider uppercase text-emerald-400',
    tfootValueClass: 'text-white',
  },
  classic: {
    label: 'Classic',
    dotColor: '#0f172a',
    bgHex: '#e2e8f0',
    outerCanvasClass: 'w-full bg-slate-200 p-2.5 sm:p-3 rounded-2xl',
    cardClass: 'w-full bg-white border-2 border-slate-900 rounded-xl shadow-lg overflow-hidden',
    headerClass:
      'bg-white text-slate-900 px-3.5 py-3 flex items-center justify-between border-b-2 border-slate-900',
    brandClass: 'text-base font-black tracking-widest text-slate-900',
    monthClass: 'text-xs font-bold text-slate-600 text-right',
    theadRowClass:
      'bg-slate-100 text-slate-900 font-bold uppercase tracking-wider text-[11px]',
    thClass: 'border-b-2 border-slate-900',
    rowEvenClass: 'bg-white',
    rowOddClass: 'bg-slate-50/60',
    tdClass: 'border-b border-slate-300',
    tdIndexClass: 'text-slate-500 border-r border-slate-300',
    tdItemClass: 'text-slate-900 border-r border-slate-300',
    tdAmountClass: 'text-slate-900',
    tfootRowClass:
      'bg-slate-100 text-slate-900 font-extrabold text-sm border-t-2 border-slate-900',
    tfootLabelClass: 'tracking-wider uppercase text-slate-900',
    tfootValueClass: 'text-slate-900',
  },
  midnight: {
    label: 'Midnight',
    dotColor: '#34d399',
    bgHex: '#0f172a',
    outerCanvasClass: 'w-full bg-slate-900 p-2.5 sm:p-3 rounded-2xl',
    cardClass: 'w-full bg-slate-950 border-2 border-slate-700 rounded-xl shadow-lg overflow-hidden',
    headerClass:
      'bg-slate-900 text-white px-3.5 py-3 flex items-center justify-between border-b-2 border-emerald-500',
    brandClass: 'text-base font-black tracking-widest text-emerald-400',
    monthClass: 'text-xs font-semibold text-slate-300 text-right',
    theadRowClass:
      'bg-slate-900/90 text-emerald-400 font-bold uppercase tracking-wider text-[11px]',
    thClass: 'border-b border-slate-800',
    rowEvenClass: 'bg-slate-950',
    rowOddClass: 'bg-slate-900/60',
    tdClass: 'border-b border-slate-800',
    tdIndexClass: 'text-slate-500 border-r border-slate-800',
    tdItemClass: 'text-slate-100 border-r border-slate-800',
    tdAmountClass: 'text-white',
    tfootRowClass:
      'bg-slate-900 text-white font-extrabold text-sm border-t-2 border-emerald-500',
    tfootLabelClass: 'tracking-wider uppercase text-emerald-400',
    tfootValueClass: 'text-emerald-300',
  },
  receipt: {
    label: 'Receipt',
    dotColor: '#d97706',
    bgHex: '#e7e0d2',
    outerCanvasClass: 'w-full bg-[#e7e0d2] p-2.5 sm:p-3 rounded-2xl',
    cardClass:
      'w-full bg-[#faf6ee] border-2 border-stone-800 rounded-xl shadow-lg overflow-hidden font-mono',
    headerClass:
      'bg-[#f2eadb] text-stone-900 px-3.5 py-3 flex items-center justify-between border-b-2 border-dashed border-stone-400',
    brandClass: 'text-base font-black tracking-widest text-stone-900',
    monthClass: 'text-xs font-bold text-stone-700 text-right',
    theadRowClass:
      'bg-[#f2eadb] text-stone-800 font-bold uppercase tracking-wider text-[11px]',
    thClass: 'border-b border-dashed border-stone-400',
    rowEvenClass: 'bg-[#faf6ee]',
    rowOddClass: 'bg-[#f5efe3]',
    tdClass: 'border-b border-dashed border-stone-300',
    tdIndexClass: 'text-stone-500 border-r border-dashed border-stone-300',
    tdItemClass: 'text-stone-900 border-r border-dashed border-stone-300',
    tdAmountClass: 'text-stone-900',
    tfootRowClass:
      'bg-stone-900 text-[#faf6ee] font-extrabold text-sm border-t-2 border-stone-900',
    tfootLabelClass: 'tracking-wider uppercase text-amber-300',
    tfootValueClass: 'text-white',
  },
};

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

function getEntriesSignature(list: Entry[]): string {
  return list.map((e) => `${e.id}:${e.items}:${e.amount}`).join('|');
}

export default function HomeKartApp() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [monthKey, setMonthKey] = useState<string>(getMaldivesMonthKey);
  const [tab, setTab] = useState<'log' | 'trends' | 'export'>('log');
  const [exportTheme, setExportTheme] = useState<ExportThemeKey>('emerald');

  const [trendData, setTrendData] = useState<MonthSummary[]>([]);
  const [loadingTrends, setLoadingTrends] = useState(false);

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

  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  const [deletedBackup, setDeletedBackup] = useState<{
    entry: Entry;
    index: number;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const exportCardRef = useRef<HTMLDivElement>(null);
  const entriesSigRef = useRef<string>('');
  const budgetRef = useRef<number>(0);

  useEffect(() => {
    entriesSigRef.current = getEntriesSignature(entries);
  }, [entries]);

  useEffect(() => {
    budgetRef.current = monthlyBudget;
  }, [monthlyBudget]);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('homekart_export_theme') as ExportThemeKey | null;
      if (savedTheme && EXPORT_THEMES[savedTheme]) {
        setExportTheme(savedTheme);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectTheme = (theme: ExportThemeKey) => {
    setExportTheme(theme);
    try {
      localStorage.setItem('homekart_export_theme', theme);
    } catch {
      // Ignore storage errors
    }
  };

  const fetchBudget = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      const json = await res.json();
      if (res.ok && typeof json.monthly_budget === 'number') {
        setMonthlyBudget(json.monthly_budget);
        budgetRef.current = json.monthly_budget;
        localStorage.setItem('homekart_monthly_budget', String(json.monthly_budget));
        return;
      }
    } catch {
      // Fallback to localStorage if offline
    }

    try {
      const savedBudget = localStorage.getItem('homekart_monthly_budget');
      if (savedBudget) {
        const parsed = Number(savedBudget);
        if (!isNaN(parsed) && parsed > 0) {
          setMonthlyBudget(parsed);
          budgetRef.current = parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    fetchBudget();
  }, [fetchBudget]);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        const normalized = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        entriesSigRef.current = getEntriesSignature(normalized);
        setEntries(normalized);
      }
    } catch (e) {
      console.error('Failed to fetch entries', e);
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  const fetchTrendData = useCallback(async () => {
    setLoadingTrends(true);
    try {
      const res = await fetch(`/api/trends?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.keys) && json.totals) {
        const summaries: MonthSummary[] = json.keys.map((k: string) => ({
          monthKey: k,
          shortLabel: formatShortMonth(k),
          fullLabel: formatMonthLabel(k),
          total: Number(json.totals[k]?.total || 0),
          count: Number(json.totals[k]?.count || 0),
        }));
        setTrendData(summaries);
      }
    } catch (err) {
      console.error('Failed to load trend data', err);
    } finally {
      setLoadingTrends(false);
    }
  }, [monthKey]);

  const silentRefresh = useCallback(async () => {
    if (editingId || isReordering) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }
    try {
      const [entriesRes, settingsRes] = await Promise.all([
        fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`),
        fetch('/api/settings'),
      ]);

      const entriesJson = await entriesRes.json();
      if (entriesRes.ok && Array.isArray(entriesJson.entries)) {
        const normalized: Entry[] = entriesJson.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        const nextSig = getEntriesSignature(normalized);
        if (nextSig !== entriesSigRef.current) {
          entriesSigRef.current = nextSig;
          setEntries(normalized);
          fetchTrendData();
        }
      }

      const settingsJson = await settingsRes.json();
      if (settingsRes.ok && typeof settingsJson.monthly_budget === 'number') {
        if (settingsJson.monthly_budget !== budgetRef.current) {
          budgetRef.current = settingsJson.monthly_budget;
          setMonthlyBudget(settingsJson.monthly_budget);
          localStorage.setItem(
            'homekart_monthly_budget',
            String(settingsJson.monthly_budget)
          );
        }
      }
    } catch {
      // Ignore silent background errors
    }
  }, [monthKey, editingId, isReordering, fetchTrendData]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  useEffect(() => {
    fetchTrendData();
  }, [fetchTrendData]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (interval) clearInterval(interval);
      interval = setInterval(silentRefresh, 10000);
    };

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        silentRefresh();
        startPolling();
      } else {
        stopPolling();
      }
    };

    if (document.visibilityState === 'visible') {
      startPolling();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopPolling();
    };
  }, [silentRefresh]);

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

  const liveTrendData = useMemo(() => {
    if (trendData.length === 0) return [];
    return trendData.map((m) =>
      m.monthKey === monthKey
        ? { ...m, total: totalAmount, count: entries.length }
        : m
    );
  }, [trendData, monthKey, totalAmount, entries.length]);

  const prevMonthSummary = useMemo(() => {
    if (liveTrendData.length < 2) return null;
    return liveTrendData[liveTrendData.length - 2];
  }, [liveTrendData]);

  const monthDiff = useMemo(() => {
    if (!prevMonthSummary || prevMonthSummary.total === 0) return null;
    const diff = totalAmount - prevMonthSummary.total;
    const pct = Math.round((diff / prevMonthSummary.total) * 100);
    return {
      diff,
      pct,
      prevShort: prevMonthSummary.shortLabel,
      prevTotal: prevMonthSummary.total,
    };
  }, [prevMonthSummary, totalAmount]);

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
    const lines = pasteText.split(/\r?\n/);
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
    if (isReordering) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= entries.length) return;

    const currentEntry = entries[index];
    const targetEntry = entries[targetIndex];

    const movingItems =
      editingId === currentEntry.id && editItems.trim()
        ? editItems.trim()
        : currentEntry.items;
    const parsedEditAmt = parseFloat(editAmount);
    const movingAmount =
      editingId === currentEntry.id && !isNaN(parsedEditAmt)
        ? parsedEditAmt
        : currentEntry.amount;

    const displacedItems = targetEntry.items;
    const displacedAmount = targetEntry.amount;

    setIsReordering(true);

    const updated = [...entries];
    updated[index] = {
      ...currentEntry,
      items: displacedItems,
      amount: displacedAmount,
    };
    updated[targetIndex] = {
      ...targetEntry,
      items: movingItems,
      amount: movingAmount,
    };
    setEntries(updated);

    if (editingId === currentEntry.id) {
      setEditingId(targetEntry.id);
      setEditItems(movingItems);
      setEditAmount(String(movingAmount));
    }

    try {
      const [res1, res2] = await Promise.all([
        fetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: currentEntry.id,
            items: displacedItems,
            amount: displacedAmount,
          }),
        }),
        fetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: targetEntry.id,
            items: movingItems,
            amount: movingAmount,
          }),
        }),
      ]);

      if (!res1.ok || !res2.ok) {
        await fetchEntries();
      }
    } catch (err) {
      console.error('Reorder failed', err);
      await fetchEntries();
    } finally {
      setIsReordering(false);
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

  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(budgetInput);
    const nextBudget = !isNaN(val) && val > 0 ? val : 0;

    setMonthlyBudget(nextBudget);
    budgetRef.current = nextBudget;
    setShowBudgetModal(false);

    try {
      if (nextBudget > 0) {
        localStorage.setItem('homekart_monthly_budget', String(nextBudget));
      } else {
        localStorage.removeItem('homekart_monthly_budget');
      }

      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthly_budget: nextBudget }),
      });
    } catch (err) {
      console.error('Failed to sync budget', err);
    }
  };

  const activeTheme = EXPORT_THEMES[exportTheme];

  const handleShareOrDownloadImage = async () => {
    if (!exportCardRef.current) return;
    setIsExporting(true);

    try {
      const dataUrl = await toPng(exportCardRef.current, {
        pixelRatio: 3,
        backgroundColor: activeTheme.bgHex,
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

  const maxTrendTotal = useMemo(() => {
    if (liveTrendData.length === 0) return 1;
    return Math.max(1, ...liveTrendData.map((m) => m.total));
  }, [liveTrendData]);

  const sixMonthAverage = useMemo(() => {
    const activeMonths = liveTrendData.filter((m) => m.total > 0);
    if (activeMonths.length === 0) return 0;
    const sum = activeMonths.reduce((acc, m) => acc + m.total, 0);
    return Math.round(sum / activeMonths.length);
  }, [liveTrendData]);

  const avgPerTrip = entries.length > 0 ? Math.round(totalAmount / entries.length) : 0;

  return (
    <div className="min-h-screen max-w-lg mx-auto flex flex-col bg-slate-50 pb-24 shadow-xl">
      <header className="sticky top-0 z-20 bg-slate-900 text-white px-4 pt-4 pb-3 shadow-md">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-wider text-emerald-400">
                HOMEKART
              </h1>
              <button
                type="button"
                onClick={() => {
                  fetchEntries();
                  fetchTrendData();
                  fetchBudget();
                }}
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
            <span className="text-xl font-bold tabular-nums text-white block leading-tight">
              {totalAmount.toLocaleString()}
            </span>
            {monthDiff && (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded mt-0.5 tabular-nums ${
                  monthDiff.diff <= 0
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {monthDiff.diff <= 0 ? (
                  <TrendingDown className="w-2.5 h-2.5" />
                ) : (
                  <TrendingUp className="w-2.5 h-2.5" />
                )}
                {monthDiff.diff <= 0
                  ? `${Math.abs(monthDiff.diff).toLocaleString()} less vs ${monthDiff.prevShort}`
                  : `+${monthDiff.diff.toLocaleString()} vs ${monthDiff.prevShort}`}
              </span>
            )}
          </div>
        </div>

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

        <div className="grid grid-cols-3 gap-1.5 mt-3 bg-slate-800 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition ${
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
            onClick={() => setTab('trends')}
            className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition ${
              tab === 'trends'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Trends
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition ${
              tab === 'export'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Photo
          </button>
        </div>
      </header>

      {tab === 'log' && (
        <main className="flex-1 px-3 pt-3">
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
                                  disabled={realIndex === 0 || isReordering}
                                  className="p-1.5 bg-white border border-slate-300 disabled:opacity-30 text-slate-600 rounded-md active:scale-95"
                                  title="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveEntry(realIndex, 1)}
                                  disabled={realIndex === entries.length - 1 || isReordering}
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
                              disabled={isReordering}
                              className="flex items-center gap-1 bg-emerald-600 disabled:opacity-50 text-white px-2.5 py-1.5 rounded-md text-xs font-semibold shadow-sm active:scale-95"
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

      {tab === 'trends' && (
        <main className="flex-1 px-3 pt-3 space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Month Comparison
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200/80">
                <span className="text-[11px] font-medium text-slate-500 block">
                  {formatMonthLabel(monthKey)}
                </span>
                <span className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                  {totalAmount.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-400">
                  {entries.length} {entries.length === 1 ? 'trip' : 'trips'}
                </span>
              </div>

              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200/80">
                <span className="text-[11px] font-medium text-slate-500 block">
                  {prevMonthSummary ? prevMonthSummary.fullLabel : 'Previous Month'}
                </span>
                <span className="text-lg font-extrabold text-slate-700 tabular-nums mt-0.5 block">
                  {prevMonthSummary ? prevMonthSummary.total.toLocaleString() : '0'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {prevMonthSummary
                    ? `${prevMonthSummary.count} ${
                        prevMonthSummary.count === 1 ? 'trip' : 'trips'
                      }`
                    : 'No data'}
                </span>
              </div>
            </div>

            {monthDiff ? (
              <div
                className={`mt-3 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between ${
                  monthDiff.diff <= 0
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {monthDiff.diff <= 0 ? (
                    <TrendingDown className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <TrendingUp className="w-4 h-4 text-amber-600" />
                  )}
                  {monthDiff.diff <= 0
                    ? `Down ${Math.abs(monthDiff.diff).toLocaleString()} vs ${monthDiff.prevShort}`
                    : `Up ${monthDiff.diff.toLocaleString()} vs ${monthDiff.prevShort}`}
                </span>
                <span className="tabular-nums font-bold">
                  {monthDiff.diff > 0 ? `+${monthDiff.pct}%` : `${monthDiff.pct}%`}
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 mt-3">
                Add entries in {prevMonthSummary?.fullLabel || 'last month'} to unlock
                percentage comparison.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
              <span className="text-[11px] font-medium text-slate-400 block">
                Avg. Per Trip ({formatShortMonth(monthKey)})
              </span>
              <span className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                {avgPerTrip.toLocaleString()}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
              <span className="text-[11px] font-medium text-slate-400 block">
                6-Month Average
              </span>
              <span className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                {sixMonthAverage.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                6-Month Spending Trend
              </h2>
              <span className="text-[11px] text-slate-400">Tap bar to view month</span>
            </div>

            {loadingTrends && liveTrendData.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                Loading trend history...
              </div>
            ) : (
              <div className="space-y-2.5">
                {liveTrendData.map((item) => {
                  const isSelected = item.monthKey === monthKey;
                  const widthPct =
                    item.total > 0
                      ? Math.max(6, Math.round((item.total / maxTrendTotal) * 100))
                      : 0;

                  return (
                    <button
                      key={item.monthKey}
                      type="button"
                      onClick={() => {
                        setMonthKey(item.monthKey);
                        setTab('log');
                      }}
                      className="w-full text-left group block"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span
                          className={`font-semibold ${
                            isSelected
                              ? 'text-emerald-700 font-bold'
                              : 'text-slate-600 group-hover:text-slate-900'
                          }`}
                        >
                          {item.fullLabel}
                          {isSelected && (
                            <span className="ml-1.5 text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                              Selected
                            </span>
                          )}
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {item.total.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isSelected
                              ? 'bg-emerald-600'
                              : 'bg-slate-400 group-hover:bg-slate-600'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      {tab === 'export' && (
        <main className="flex-1 px-2.5 pt-3">
          {/* Compact 4-Column Theme Switcher */}
          <div className="grid grid-cols-4 gap-1.5 mb-3 bg-slate-200/80 p-1 rounded-xl">
            {(Object.keys(EXPORT_THEMES) as ExportThemeKey[]).map((key) => {
              const t = EXPORT_THEMES[key];
              const isActive = exportTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectTheme(key)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-1 rounded-lg text-[11px] font-bold transition ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: t.dotColor }}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleShareOrDownloadImage}
            disabled={isExporting || entries.length === 0}
            className="w-full mb-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold py-3 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition"
          >
            <Share className="w-4 h-4" />
            {isExporting ? 'Generating Image...' : 'Save to iPhone Photos / Share'}
          </button>

          {/* Full-Width Framed Outer Export Canvas */}
          <div ref={exportCardRef} className={activeTheme.outerCanvasClass}>
            <div className={activeTheme.cardClass}>
              <div className={activeTheme.headerClass}>
                <div className={activeTheme.brandClass}>HOMEKART</div>
                <div className={activeTheme.monthClass}>
                  {formatMonthLabel(monthKey)}
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className={activeTheme.theadRowClass}>
                    <th
                      className={`${activeTheme.thClass} border-r border-inherit py-2 px-2 text-center w-9`}
                    >
                      #
                    </th>
                    <th
                      className={`${activeTheme.thClass} border-r border-inherit py-2 px-2.5 text-left`}
                    >
                      Items
                    </th>
                    <th
                      className={`${activeTheme.thClass} py-2 px-2.5 text-right w-20`}
                    >
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, index) => (
                    <tr
                      key={entry.id}
                      className={
                        index % 2 === 0
                          ? activeTheme.rowEvenClass
                          : activeTheme.rowOddClass
                      }
                    >
                      <td
                        className={`${activeTheme.tdClass} ${activeTheme.tdIndexClass} py-1.5 px-2 text-center font-semibold tabular-nums`}
                      >
                        {index + 1}
                      </td>
                      <td
                        className={`${activeTheme.tdClass} ${activeTheme.tdItemClass} py-1.5 px-2.5 font-medium leading-snug`}
                      >
                        {entry.items}
                      </td>
                      <td
                        className={`${activeTheme.tdClass} ${activeTheme.tdAmountClass} py-1.5 px-2.5 text-right font-semibold tabular-nums`}
                      >
                        {entry.amount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className={activeTheme.tfootRowClass}>
                    <td
                      colSpan={2}
                      className={`py-2.5 px-3 text-left ${activeTheme.tfootLabelClass}`}
                    >
                      Total
                    </td>
                    <td
                      className={`py-2.5 px-2.5 text-right tabular-nums ${activeTheme.tfootValueClass}`}
                    >
                      {totalAmount.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </main>
      )}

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
              Set a monthly target to sync across your iPhone and PC (leave blank
              or 0 to hide).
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
              placeholder="Apples, banana, noodles 87&#10;Honey, yoghurt 122&#10;Butter 40"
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
