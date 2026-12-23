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
  ArrowUp,
  ArrowDown,
  RotateCcw,
  TrendingUp,
  Settings,
  Copy,
  AlertTriangle,
  Lock,
  Users,
} from 'lucide-react';
import { parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';

interface Entry {
  id: string;
  month_key: string;
  items: string;
  amount: number;
  entry_date?: string | null;
  created_at?: string;
}

type ExportThemeKey = 'emerald' | 'classic' | 'midnight' | 'receipt';
type EnvKey = 'mine' | 'spouse';

const APP_THEMES: Record<
  EnvKey,
  {
    name: string;
    headerBg: string;
    headerBorder: string;
    brand: string;
    tabActive: string;
    btnPrimary: string;
    btnIcon: string;
    chip: string;
    bar: string;
    focusBorder: string;
    activeText: string;
    activeBgSoft: string;
    activeBorderSoft: string;
    toggleOn: string;
  }
> = {
  mine: {
    name: 'Adam',
    headerBg: 'bg-slate-900',
    headerBorder: 'border-slate-800',
    brand: 'text-emerald-400',
    tabActive: 'bg-emerald-600 text-white shadow',
    btnPrimary: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    btnIcon: 'bg-emerald-600 disabled:bg-slate-300 text-white',
    chip: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200',
    bar: 'bg-emerald-500',
    focusBorder: 'focus:border-emerald-600',
    activeText: 'text-emerald-700',
    activeBgSoft: 'bg-emerald-50',
    activeBorderSoft: 'border-emerald-200',
    toggleOn: 'bg-emerald-600',
  },
  spouse: {
    name: 'Amee',
    headerBg: 'bg-indigo-950',
    headerBorder: 'border-indigo-900',
    brand: 'text-violet-400',
    tabActive: 'bg-violet-600 text-white shadow',
    btnPrimary: 'bg-violet-600 hover:bg-violet-700 text-white',
    btnIcon: 'bg-violet-600 disabled:bg-slate-300 text-white',
    chip: 'bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200',
    bar: 'bg-violet-500',
    focusBorder: 'focus:border-violet-600',
    activeText: 'text-violet-700',
    activeBgSoft: 'bg-violet-50',
    activeBorderSoft: 'border-violet-200',
    toggleOn: 'bg-violet-600',
  },
};

interface TrendMonthData {
  monthKey: string;
  label: string;
  shortLabel: string;
  total: number;
  count: number;
}

const EXPORT_THEMES: Record<
  ExportThemeKey,
  {
    name: string;
    dot: string;
    outerCanvas: string;
    card: string;
    banner: string;
    brand: string;
    month: string;
    theadRow: string;
    thIndex: string;
    thItems: string;
    thAmount: string;
    trEven: string;
    trOdd: string;
    tdIndex: string;
    tdItems: string;
    tdAmount: string;
    tfootRow: string;
    tfootLabel: string;
    tfootAmount: string;
  }
> = {
  emerald: {
    name: 'Emerald',
    dot: 'bg-emerald-500',
    outerCanvas: 'bg-slate-200 p-2.5 sm:p-3',
    card: 'w-full bg-white rounded-xl border-2 border-slate-900 shadow-md overflow-hidden',
    banner:
      'bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b-2 border-emerald-500',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-200 text-right',
    theadRow:
      'bg-emerald-700 text-white font-bold uppercase tracking-wider text-[11px]',
    thIndex: 'border-b border-r border-emerald-600 py-2 px-2 text-center w-9',
    thItems: 'border-b border-r border-emerald-600 py-2 px-2.5 text-left',
    thAmount: 'border-b border-emerald-600 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-white',
    trOdd: 'bg-slate-50',
    tdIndex:
      'border-b border-r border-slate-300 py-1.5 px-2 text-center font-semibold text-slate-600 tabular-nums',
    tdItems:
      'border-b border-r border-slate-300 py-1.5 px-2.5 text-slate-900 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-slate-300 py-1.5 px-3 text-center font-semibold text-slate-900 tabular-nums',
    tfootRow: 'bg-slate-900 text-white font-extrabold text-sm',
    tfootLabel:
      'py-2.5 px-3 text-left tracking-wide uppercase text-emerald-400',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-white',
  },
  classic: {
    name: 'Classic',
    dot: 'bg-slate-800',
    outerCanvas: 'bg-slate-200 p-2.5 sm:p-3',
    card: 'w-full bg-white rounded-xl border-2 border-slate-900 shadow-md overflow-hidden',
    banner:
      'bg-white text-slate-900 px-4 py-3 flex items-center justify-between border-b-2 border-slate-900',
    brand: 'text-base font-black tracking-widest text-slate-900',
    month: 'text-xs font-bold text-slate-600 text-right',
    theadRow:
      'bg-slate-100 text-slate-900 font-bold uppercase tracking-wider text-[11px]',
    thIndex: 'border-b border-r border-slate-400 py-2 px-2 text-center w-9',
    thItems: 'border-b border-r border-slate-400 py-2 px-2.5 text-left',
    thAmount: 'border-b border-r border-slate-400 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-white',
    trOdd: 'bg-slate-50/70',
    tdIndex:
      'border-b border-r border-slate-300 py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums',
    tdItems:
      'border-b border-r border-slate-300 py-1.5 px-2.5 text-slate-900 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-slate-300 py-1.5 px-3 text-center font-semibold text-slate-900 tabular-nums',
    tfootRow: 'bg-slate-100 text-slate-900 font-extrabold text-sm border-t-2 border-slate-900',
    tfootLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-slate-900',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-slate-900',
  },
  midnight: {
    name: 'Midnight',
    dot: 'bg-indigo-500',
    outerCanvas: 'bg-slate-900 p-2.5 sm:p-3',
    card: 'w-full bg-slate-950 rounded-xl border border-slate-700 shadow-xl overflow-hidden',
    banner:
      'bg-slate-950 text-white px-4 py-3 flex items-center justify-between border-b border-emerald-500/60',
    brand: 'text-base font-black tracking-widest text-emerald-400',
    month: 'text-xs font-semibold text-slate-300 text-right',
    theadRow:
      'bg-slate-900 text-emerald-400 font-bold uppercase tracking-wider text-[11px]',
    thIndex: 'border-b border-r border-slate-800 py-2 px-2 text-center w-9',
    thItems: 'border-b border-r border-slate-800 py-2 px-2.5 text-left',
    thAmount: 'border-b border-r border-slate-800 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-slate-950',
    trOdd: 'bg-slate-900/50',
    tdIndex:
      'border-b border-r border-slate-800 py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums',
    tdItems:
      'border-b border-r border-slate-800 py-1.5 px-2.5 text-slate-100 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-slate-800 py-1.5 px-3 text-center font-semibold text-white tabular-nums',
    tfootRow:
      'bg-slate-900 text-white font-extrabold text-sm border-t border-emerald-500/60',
    tfootLabel:
      'py-2.5 px-3 text-left tracking-wide uppercase text-emerald-400',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-emerald-400',
  },
  receipt: {
    name: 'Receipt',
    dot: 'bg-amber-600',
    outerCanvas: 'bg-[#e7e0d2] p-2.5 sm:p-3',
    card: 'w-full bg-[#faf6ee] rounded-xl border border-stone-400 shadow-md overflow-hidden font-mono',
    banner:
      'bg-[#f3ece0] text-stone-900 px-4 py-3 flex items-center justify-between border-b border-dashed border-stone-400',
    brand: 'text-base font-black tracking-widest text-stone-900',
    month: 'text-xs font-bold text-stone-600 text-right',
    theadRow:
      'bg-[#f3ece0] text-stone-700 font-bold uppercase tracking-wider text-[11px]',
    thIndex:
      'border-b border-r border-dashed border-stone-400 py-2 px-2 text-center w-9',
    thItems:
      'border-b border-r border-dashed border-stone-400 py-2 px-2.5 text-left',
    thAmount:
      'border-b border-dashed border-stone-400 py-2 px-3 text-center whitespace-nowrap w-20',
    trEven: 'bg-[#faf6ee]',
    trOdd: 'bg-[#f5efe4]',
    tdIndex:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-2 text-center font-semibold text-stone-500 tabular-nums',
    tdItems:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-2.5 text-stone-900 font-medium leading-snug break-words',
    tdAmount:
      'border-b border-r border-dashed border-stone-300 py-1.5 px-3 text-center font-semibold text-stone-900 tabular-nums',
    tfootRow:
      'bg-[#f3ece0] text-stone-900 font-extrabold text-sm border-t border-dashed border-stone-500',
    tfootLabel: 'py-2.5 px-3 text-left tracking-wide uppercase text-stone-800',
    tfootAmount: 'py-2.5 px-3 text-center tabular-nums text-stone-900',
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

function formatEntryDate(iso?: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function formatEntryDateFull(iso?: string | null): string {
  if (!iso) return 'Date not recorded';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function resolveQuickDate(raw: string, monthKey: string): {
  cleaned: string;
  entryDate: string | null;
} {
  const [year, month] = monthKey.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');

  const dayMatch = raw.match(/^\s*(\d{1,2})d\s+(.+)$/i);
  if (dayMatch) {
    const day = Math.min(31, Math.max(1, Number(dayMatch[1])));
    return {
      cleaned: dayMatch[2],
      entryDate: `${year}-${pad(month)}-${pad(day)}`,
    };
  }

  if (/^\s*yesterday\s+/i.test(raw)) {
    const now = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const y = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
    return {
      cleaned: raw.replace(/^\s*yesterday\s+/i, ''),
      entryDate: y.toISOString().slice(0, 10),
    };
  }

  return { cleaned: raw, entryDate: null };
}

function getEntriesSignature(list: Entry[]): string {
  return list.map((e) => `${e.id}:${e.items}:${Number(e.amount)}:${e.entry_date ?? ''}`).join('|');
}

export default function HomeKartApp() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [envKey, setEnvKey] = useState<EnvKey>('mine');
  const [isMineShared, setIsMineShared] = useState<boolean>(false);
  const [minePin, setMinePin] = useState<string>('');
  const [pinInput, setPinInput] = useState<string>('');
  const [showPinModal, setShowPinModal] = useState<boolean>(false);
  const [pinEntry, setPinEntry] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [monthKey, setMonthKey] = useState<string>(getMaldivesMonthKey);
  const [tab, setTab] = useState<'log' | 'trends' | 'export'>('log');

  const [quickInput, setQuickInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchAllMonths, setSearchAllMonths] = useState(false);
  const [allEntries, setAllEntries] = useState<Entry[]>([]);
  const [loadingAllEntries, setLoadingAllEntries] = useState(false);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const [pinnedStaples, setPinnedStaples] = useState<string[]>([]);
  const [pinnedStaplesInput, setPinnedStaplesInput] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItems, setEditItems] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [isReordering, setIsReordering] = useState(false);

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportTheme, setExportTheme] = useState<ExportThemeKey>('emerald');
  const [showExportIndex, setShowExportIndex] = useState<boolean>(true);
  const [showExportDates, setShowExportDates] = useState<boolean>(false);

  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [autoHideBinIcon, setAutoHideBinIcon] = useState<boolean>(false);

  const [showTrashModal, setShowTrashModal] = useState(false);
  const [trashedEntries, setTrashedEntries] = useState<Entry[]>([]);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [trashFilterMonth, setTrashFilterMonth] = useState<string>('ALL');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedFormat, setCopiedFormat] = useState<'text' | 'csv' | null>(null);

  const [trendMonths, setTrendMonths] = useState<TrendMonthData[]>([]);
  const [loadingTrends, setLoadingTrends] = useState(false);

  const [deletedBackup, setDeletedBackup] = useState<{
    entry: Entry;
    index: number;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number; id: string } | null>(null);

  const lastEntriesSigRef = useRef<string>('');
  const lastBudgetRef = useRef<number>(0);
  const exportCardRef = useRef<HTMLDivElement>(null);
  const budgetInputRef = useRef<HTMLInputElement>(null);
  const pasteTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const savedEnv = localStorage.getItem('homekart_env_key') as EnvKey | null;
      if (savedEnv === 'mine' || savedEnv === 'spouse') {
        setEnvKey(savedEnv);
      }
      const savedTheme = localStorage.getItem('homekart_export_theme') as ExportThemeKey | null;
      if (savedTheme && EXPORT_THEMES[savedTheme]) {
        setExportTheme(savedTheme);
      }
      const savedAutoHide = localStorage.getItem('homekart_autohide_bin');
      if (savedAutoHide === 'true') {
        setAutoHideBinIcon(true);
      }
      const savedPinned = localStorage.getItem('homekart_pinned_staples');
      if (savedPinned) {
        const parsedPinned = savedPinned
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        setPinnedStaples(parsedPinned);
        setPinnedStaplesInput(parsedPinned.join(', '));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectTheme = (themeKey: ExportThemeKey) => {
    setExportTheme(themeKey);
    try {
      localStorage.setItem('homekart_export_theme', themeKey);
    } catch {
      // Ignore storage errors
    }
  };

  const fetchBudget = useCallback(async (onlyIfChanged = false) => {
    try {
      const res = await fetch(`/api/settings?env=${encodeURIComponent(envKey)}`);
      const json = await res.json();
      if (res.ok && typeof json.is_mine_shared === 'boolean') {
        setIsMineShared(json.is_mine_shared);
      }
      if (res.ok && typeof json.mine_pin === 'string') {
        setMinePin(json.mine_pin);
        setPinInput(json.mine_pin);
      }
      if (res.ok && typeof json.monthly_budget === 'number') {
        if (!onlyIfChanged || json.monthly_budget !== lastBudgetRef.current) {
          lastBudgetRef.current = json.monthly_budget;
          setMonthlyBudget(json.monthly_budget);
        }
      }
    } catch {
      // Ignore network errors
    }
  }, [envKey]);

  useEffect(() => {
    fetchBudget(false);
  }, [fetchBudget]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showPasteModal) setShowPasteModal(false);
        else if (showQuickAdd) setShowQuickAdd(false);
        else if (showSettingsModal) setShowSettingsModal(false);
        else if (showTrashModal) setShowTrashModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showPasteModal, showQuickAdd, showSettingsModal, showTrashModal]);

  useEffect(() => {
    if (showSettingsModal) {
      setTimeout(() => budgetInputRef.current?.focus(), 50);
    }
  }, [showSettingsModal]);

  useEffect(() => {
    if (showQuickAdd) {
      setTimeout(() => quickInputRef.current?.focus(), 60);
    }
  }, [showQuickAdd]);

  useEffect(() => {
    if (showPasteModal) {
      setTimeout(() => pasteTextareaRef.current?.focus(), 50);
    }
  }, [showPasteModal]);

  const fetchTrends = useCallback(async (targetMonthKey: string) => {
    setLoadingTrends(true);
    try {
      const res = await fetch(`/api/trends?month=${encodeURIComponent(targetMonthKey)}&env=${encodeURIComponent(envKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.keys) && json.totals) {
        const results: TrendMonthData[] = json.keys.map((k: string) => ({
          monthKey: k,
          label: formatMonthLabel(k),
          shortLabel: formatShortMonth(k),
          total: Number(json.totals[k]?.total || 0),
          count: Number(json.totals[k]?.count || 0),
        }));
        setTrendMonths(results);
      }
    } catch {
      // Ignore trend fetch errors
    } finally {
      setLoadingTrends(false);
    }
  }, [envKey]);

  useEffect(() => {
    fetchTrends(monthKey);
  }, [monthKey, fetchTrends]);

  const fetchTrash = useCallback(async () => {
    setLoadingTrash(true);
    try {
      const res = await fetch(`/api/entries?trash=true&env=${encodeURIComponent(envKey)}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setErrorBanner(json.error || 'Could not load Recycle Bin.');
        return;
      }
      if (Array.isArray(json.entries)) {
        setTrashedEntries(
          json.entries.map((row: Entry) => ({
            ...row,
            amount: Number(row.amount),
          }))
        );
      }
    } catch {
      setErrorBanner('Offline or unreachable while loading Recycle Bin.');
    } finally {
      setLoadingTrash(false);
    }
  }, [envKey]);

  useEffect(() => {
    fetchTrash();
  }, [fetchTrash]);

  const handleRestoreEntry = async (id: string) => {
    try {
      const res = await fetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, restore: true }),
      });
      if (!res.ok) {
        setErrorBanner('Failed to restore entry.');
        return;
      }
      setErrorBanner(null);
      setTrashedEntries((prev) => prev.filter((item) => item.id !== id));
      await fetchEntries();
      fetchTrends(monthKey);
    } catch {
      setErrorBanner('Offline or unreachable while restoring entry.');
    }
  };

  const handlePermanentDelete = async (id: string) => {
    try {
      const res = await fetch(
        `/api/entries?id=${encodeURIComponent(id)}&permanent=true`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        setErrorBanner('Failed to permanently delete entry.');
        return;
      }
      setErrorBanner(null);
      setConfirmDeleteId(null);
      setTrashedEntries((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorBanner('Offline or unreachable while deleting entry.');
    }
  };

  const handleEmptyTrash = async () => {
    try {
      const res = await fetch(`/api/entries?empty_trash=true&env=${encodeURIComponent(envKey)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setErrorBanner('Failed to empty Recycle Bin.');
        return;
      }
      setErrorBanner(null);
      setConfirmEmptyTrash(false);
      setTrashedEntries([]);
    } catch {
      setErrorBanner('Offline or unreachable while emptying Recycle Bin.');
    }
  };

  const toggleAutoHideBin = () => {
    setAutoHideBinIcon((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('homekart_autohide_bin', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const normalizeItemText = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const findDuplicateEntry = (items: string, amount: number) => {
    const normItems = normalizeItemText(items);
    return entries.find(
      (e) => normalizeItemText(e.items) === normItems && Number(e.amount) === Number(amount)
    );
  };

  const handleCopyExport = async (format: 'text' | 'csv') => {
    const content =
      format === 'csv'
        ? [
            'Index,Items,Amount,Month',
            ...entries.map(
              (e, idx) =>
                `${idx + 1},"${e.items.replace(/"/g, '""')}",${Number(e.amount)},${e.month_key}`
            ),
          ].join('\n')
        : [
            `HOMEKART — ${formatMonthLabel(monthKey)}`,
            ...entries.map((e, idx) => `${idx + 1}. ${e.items} — ${e.amount.toLocaleString()}`),
            `Total: ${totalAmount.toLocaleString()}`,
          ].join('\n');

    try {
      await navigator.clipboard.writeText(content);
      setCopiedFormat(format);
      setTimeout(() => setCopiedFormat(null), 2000);
    } catch {
      setErrorBanner('Could not copy to clipboard.');
    }
  };

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}&env=${encodeURIComponent(envKey)}`);
      const json = await res.json();
      if (!res.ok) {
        setErrorBanner(json.error || 'Failed to load entries.');
      }
      if (res.ok && Array.isArray(json.entries)) {
        setErrorBanner(null);
        const normalized = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        lastEntriesSigRef.current = getEntriesSignature(normalized);
        setEntries(normalized);
      }
    } catch (e) {
      console.error('Failed to fetch entries', e);
    } finally {
      setLoading(false);
    }
  }, [monthKey, envKey]);

  const silentRefresh = useCallback(async () => {
    if (editingId || isReordering) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }

    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}&env=${encodeURIComponent(envKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        const normalized = json.entries.map((row: Entry) => ({
          ...row,
          amount: Number(row.amount),
        }));
        const nextSig = getEntriesSignature(normalized);
        if (nextSig !== lastEntriesSigRef.current) {
          lastEntriesSigRef.current = nextSig;
          setEntries(normalized);
          fetchTrends(monthKey);
        }
      }
      fetchBudget(true);
    } catch {
      // Ignore silent background errors
    }
  }, [monthKey, envKey, editingId, isReordering, fetchBudget, fetchTrends]);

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
    const interval = setInterval(silentRefresh, 10000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [silentRefresh]);

  useEffect(() => {
    if (!searchAllMonths) return;
    let active = true;
    setLoadingAllEntries(true);
    fetch(`/api/entries?all=true&env=${encodeURIComponent(envKey)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (active && Array.isArray(json.entries)) {
          setAllEntries(
            json.entries.map((row: Entry) => ({
              ...row,
              amount: Number(row.amount),
            }))
          );
        }
      })
      .catch(() => setErrorBanner('Could not load all months for search.'))
      .finally(() => {
        if (active) setLoadingAllEntries(false);
      });
    return () => {
      active = false;
    };
  }, [searchAllMonths, envKey, entries.length]);

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);
  const prevMonthData = useMemo(
    () => trendMonths.find((m) => m.monthKey === prevMonthKey) || null,
    [trendMonths, prevMonthKey]
  );

  const monthDiff = prevMonthData ? totalAmount - prevMonthData.total : 0;
  const monthDiffPercent =
    prevMonthData && prevMonthData.total > 0
      ? Math.round((monthDiff / prevMonthData.total) * 100)
      : null;

  const searchPool = searchAllMonths && allEntries.length > 0 ? allEntries : entries;

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return searchPool
      .filter((entry) => {
        const shortDate = formatEntryDate(entry.entry_date)?.toLowerCase() ?? '';
        const fullDate = formatEntryDateFull(entry.entry_date).toLowerCase();
        return (
          entry.items.toLowerCase().includes(q) ||
          String(entry.amount).includes(q) ||
          entry.month_key.toLowerCase().includes(q) ||
          (entry.entry_date ?? '').includes(q) ||
          shortDate.includes(q) ||
          fullDate.includes(q)
        );
      })
      .sort((a, b) => {
        const da = a.entry_date ?? '';
        const db = b.entry_date ?? '';
        if (da !== db) return db.localeCompare(da);
        return b.month_key.localeCompare(a.month_key);
      });
  }, [entries, allEntries, searchAllMonths, searchQuery]);

  const lastBoughtMatch = useMemo(() => {
    if (!searchQuery.trim() || filteredEntries.length === 0) return null;
    return filteredEntries[0];
  }, [searchQuery, filteredEntries]);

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
    const pinnedSet = new Set(pinnedStaples.map((s) => s.toLowerCase()));
    const autoList = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .map((item) => item.label)
      .filter((label) => !pinnedSet.has(label.toLowerCase()));
    return [...pinnedStaples, ...autoList].slice(0, 8);
  }, [entries, pinnedStaples]);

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

  const quickPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    const { cleaned, entryDate } = resolveQuickDate(quickInput, monthKey);
    const parsed = parseSmartLine(cleaned);
    if (!parsed) return null;
    return {
      items: parsed.items,
      amount: parsed.amount,
      dateLabel: entryDate ? formatEntryDate(entryDate) : null,
    };
  }, [quickInput, monthKey]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const { cleaned, entryDate } = resolveQuickDate(quickInput, monthKey);
    const parsed = parseSmartLine(cleaned);
    if (!parsed) return;

    const dup = findDuplicateEntry(parsed.items, parsed.amount);
    if (dup) {
      setDuplicateWarning(`Possible duplicate in ${formatMonthLabel(monthKey)}: "${dup.items}" (${dup.amount.toLocaleString()})`);
    } else {
      setDuplicateWarning(null);
    }

    setQuickInput('');
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env_key: envKey,
          month_key: monthKey,
          items: parsed.items,
          amount: parsed.amount,
          ...(entryDate ? { entry_date: entryDate } : {}),
        }),
      });
      const json = await res.json();
      if (res.ok && json.entry) {
        setEntries((prev) => {
          const next = [
            ...prev,
            { ...json.entry, amount: Number(json.entry.amount) },
          ];
          lastEntriesSigRef.current = getEntriesSignature(next);
          return next;
        });
        fetchTrends(monthKey);
        setShowQuickAdd(false);
      }
    } catch (err) {
      console.error('Add failed', err);
      setErrorBanner('Could not add entry. Please check your connection.');
    }
  };

  const handleBulkPaste = async () => {
    const lines = pasteText.split(/\r?\n/);
    const dupCount = lines
      .map((l) => parseSmartLine(l))
      .filter((p): p is { items: string; amount: number } => Boolean(p && findDuplicateEntry(p.items, p.amount)))
      .length;
    if (dupCount > 0) {
      setDuplicateWarning(`${dupCount} pasted ${dupCount === 1 ? 'line matches' : 'lines match'} an existing entry this month.`);
    } else {
      setDuplicateWarning(null);
    }
    try {
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          env_key: envKey,
          month_key: monthKey,
          lines,
        }),
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        setEntries((prev) => {
          const next = [
            ...prev,
            ...json.entries.map((row: Entry) => ({
              ...row,
              amount: Number(row.amount),
            })),
          ];
          lastEntriesSigRef.current = getEntriesSignature(next);
          return next;
        });
        fetchTrends(monthKey);
      }
    } catch (err) {
      console.error('Bulk paste failed', err);
      setErrorBanner('Could not import pasted lines.');
    }
    setPasteText('');
    setShowPasteModal(false);
  };

  const startEdit = (entry: Entry) => {
    setEditingId(entry.id);
    setEditItems(entry.items);
    setEditAmount(String(entry.amount));
    setEditDate(entry.entry_date ?? '');
  };

  const saveEdit = async (id: string) => {
    const num = parseFloat(editAmount);
    if (!editItems.trim() || isNaN(num)) return;

    try {
      const res = await fetch('/api/entries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          items: editItems.trim(),
          amount: num,
          entry_date: editDate || null,
        }),
      });
      if (res.ok) {
        setEntries((prev) => {
          const next = prev.map((item) =>
            item.id === id
              ? { ...item, items: editItems.trim(), amount: num, entry_date: editDate || null }
              : item
          );
          lastEntriesSigRef.current = getEntriesSignature(next);
          return next;
        });
        setEditingId(null);
        fetchTrends(monthKey);
      }
    } catch (err) {
      console.error('Edit failed', err);
      setErrorBanner('Could not save changes.');
    }
  };

  const moveEntry = async (index: number, direction: -1 | 1) => {
    if (isReordering) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= entries.length) return;

    setIsReordering(true);

    const currentEntry = entries[index];
    const targetEntry = entries[targetIndex];

    const parsedEditAmt = parseFloat(editAmount);
    const activeItems =
      editingId === currentEntry.id && editItems.trim()
        ? editItems.trim()
        : currentEntry.items;
    const activeAmount =
      editingId === currentEntry.id && !isNaN(parsedEditAmt)
        ? parsedEditAmt
        : currentEntry.amount;
    const activeDate =
      editingId === currentEntry.id
        ? editDate || null
        : currentEntry.entry_date ?? null;
    const targetDate = targetEntry.entry_date ?? null;

    const updated = [...entries];
    updated[index] = {
      ...currentEntry,
      items: targetEntry.items,
      amount: targetEntry.amount,
      entry_date: targetDate,
    };
    updated[targetIndex] = {
      ...targetEntry,
      items: activeItems,
      amount: activeAmount,
      entry_date: activeDate,
    };
    lastEntriesSigRef.current = getEntriesSignature(updated);
    setEntries(updated);

    if (editingId === currentEntry.id) {
      setEditingId(targetEntry.id);
      setEditItems(activeItems);
      setEditAmount(String(activeAmount));
      setEditDate(activeDate ?? '');
    }

    try {
      await Promise.all([
        fetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: currentEntry.id,
            items: targetEntry.items,
            amount: targetEntry.amount,
            entry_date: targetDate,
          }),
        }),
        fetch('/api/entries', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: targetEntry.id,
            items: activeItems,
            amount: activeAmount,
            entry_date: activeDate,
          }),
        }),
      ]);
    } catch (err) {
      console.error('Reorder failed', err);
      setErrorBanner('Could not reorder entries; restored server order.');
      fetchEntries();
    } finally {
      setIsReordering(false);
    }
  };

  const deleteEntryWithUndo = async (entry: Entry, index: number) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

    setEntries((prev) => {
      const next = prev.filter((item) => item.id !== entry.id);
      lastEntriesSigRef.current = getEntriesSignature(next);
      return next;
    });
    if (editingId === entry.id) setEditingId(null);
    setDeletedBackup({ entry, index });

    undoTimerRef.current = setTimeout(() => {
      setDeletedBackup(null);
    }, 5000);

    try {
      const res = await fetch(`/api/entries?id=${encodeURIComponent(entry.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed');
      fetchTrash();
      fetchTrends(monthKey);
    } catch (err) {
      console.error('Delete failed', err);
      setErrorBanner('Could not delete entry on server; restored to list.');
      setEntries((prev) => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, entry);
        lastEntriesSigRef.current = getEntriesSignature(next);
        return next;
      });
      setDeletedBackup(null);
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
          env_key: envKey,
          month_key: entry.month_key,
          items: entry.items,
          amount: entry.amount,
          entry_date: entry.entry_date ?? null,
        }),
      });
      const json = await res.json();
      if (res.ok && json.entry) {
        setEntries((prev) => {
          const next = [
            ...prev,
            { ...json.entry, amount: Number(json.entry.amount) },
          ];
          lastEntriesSigRef.current = getEntriesSignature(next);
          return next;
        });
        fetchTrends(monthKey);
      }
    } catch (err) {
      console.error('Undo failed', err);
    }
  };

  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(budgetInput);
    const cleanVal = !isNaN(val) && val > 0 ? val : 0;

    setSavingBudget(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ env_key: envKey, monthly_budget: cleanVal, is_mine_shared: isMineShared, mine_pin: pinInput.trim() }),
      });
      const nextPinned = pinnedStaplesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      setPinnedStaples(nextPinned);
      try {
        localStorage.setItem('homekart_pinned_staples', nextPinned.join(', '));
      } catch {
        // Ignore storage errors
      }
      if (res.ok) {
        lastBudgetRef.current = cleanVal;
        setMonthlyBudget(cleanVal);
        setMinePin(pinInput.trim());
        setShowSettingsModal(false);
      }
    } catch (err) {
      console.error('Failed to save budget', err);
    } finally {
      setSavingBudget(false);
    }
  };

  const handleShareOrDownloadImage = async () => {
    if (!exportCardRef.current) return;
    setIsExporting(true);

    try {
      const dataUrl = await toPng(exportCardRef.current, {
        pixelRatio: 3,
      });

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const fileName = `HomeKart-${ui.name}-${monthKey}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `HomeKart (${ui.name}) — ${formatMonthLabel(monthKey)}`,
        });
      } else {
        const link = document.createElement('a');
        link.download = fileName;
        link.href = dataUrl;
        link.click();
      }
    } catch (err) {
      console.error('Export failed:', err);
      setErrorBanner('Could not generate export image.');
    } finally {
      setIsExporting(false);
    }
  };

  const budgetPercent =
    monthlyBudget > 0
      ? Math.min(100, Math.round((totalAmount / monthlyBudget) * 100))
      : 0;
  const budgetRemaining = monthlyBudget - totalAmount;

  const pacing = useMemo(() => {
    if (monthlyBudget <= 0) return null;
    const [y, m] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mvNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const currentKey = `${mvNow.getUTCFullYear()}-${String(mvNow.getUTCMonth() + 1).padStart(2, '0')}`;
    if (monthKey !== currentKey) return null;
    const daysLeft = Math.max(1, daysInMonth - mvNow.getUTCDate() + 1);
    const perDay = budgetRemaining > 0 ? Math.round(budgetRemaining / daysLeft) : 0;
    return budgetRemaining > 0
      ? `~${perDay.toLocaleString()}/day (${daysLeft}d left)`
      : 'Over budget';
  }, [monthlyBudget, monthKey, budgetRemaining]);

  const maxTrendTotal = useMemo(() => {
    const maxVal = Math.max(...trendMonths.map((m) => m.total), 1);
    return maxVal;
  }, [trendMonths]);

  const sixMonthAverage = useMemo(() => {
    const active = trendMonths.filter((m) => m.total > 0);
    if (active.length === 0) return 0;
    return Math.round(
      active.reduce((sum, m) => sum + m.total, 0) / active.length
    );
  }, [trendMonths]);

  const avgPerTrip =
    entries.length > 0 ? Math.round(totalAmount / entries.length) : 0;

  const t = EXPORT_THEMES[exportTheme];
  const ui = APP_THEMES[envKey];

  const applyEnvSwitch = (next: EnvKey) => {
    setEnvKey(next);
    setEditingId(null);
    setDuplicateWarning(null);
    try {
      localStorage.setItem('homekart_env_key', next);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSwitchEnv = (next: EnvKey) => {
    if (next === 'mine' && envKey === 'spouse' && !isMineShared && minePin.length > 0) {
      setPinEntry('');
      setPinError(null);
      setShowPinModal(true);
      return;
    }
    applyEnvSwitch(next);
  };

  const handleUnlockMine = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinEntry.trim() === minePin) {
      setShowPinModal(false);
      setPinEntry('');
      setPinError(null);
      applyEnvSwitch('mine');
    } else {
      setPinError('Incorrect PIN');
    }
  };

  return (
    <div className="min-h-screen max-w-lg mx-auto flex flex-col bg-slate-50 pb-24 shadow-xl">
      <header className={`sticky top-0 z-20 ${ui.headerBg} text-white px-4 pt-3.5 pb-3 shadow-md transition-colors duration-200`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className={`text-lg font-extrabold tracking-wider ${ui.brand}`}>
                HOMEKART
              </h1>
              <button
                onClick={() => {
                  fetchEntries();
                  fetchBudget(false);
                  fetchTrends(monthKey);
                }}
                className={`text-slate-400 transition ${envKey === 'mine' ? 'hover:text-emerald-400' : 'hover:text-violet-400'}`}
                title="Refresh entries"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
              </button>
              <button
                onClick={() => {
                  setBudgetInput(monthlyBudget > 0 ? String(monthlyBudget) : '');
                  fetchTrash();
                  setShowSettingsModal(true);
                }}
                className={`text-slate-400 transition ${envKey === 'mine' ? 'hover:text-emerald-400' : 'hover:text-violet-400'}`}
                title="Settings"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              {(!autoHideBinIcon || trashedEntries.length > 0) && (
                <button
                  onClick={() => {
                    fetchTrash();
                    setConfirmDeleteId(null);
                    setConfirmEmptyTrash(false);
                    setShowTrashModal(true);
                  }}
                  className={`relative text-slate-400 transition ${envKey === 'mine' ? 'hover:text-emerald-400' : 'hover:text-violet-400'}`}
                  title="Recycle Bin"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {trashedEntries.length > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full ${ui.bar} text-slate-950 text-[9px] font-bold flex items-center justify-center leading-none">
                      {trashedEntries.length}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSwitchEnv(envKey === 'mine' ? 'spouse' : 'mine')}
                className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                  envKey === 'mine'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-violet-500/20 text-violet-200 border-violet-400/50'
                }`}
                title="Switch environment (Adam / Amee)"
              >
                <span>{envKey === 'mine' ? 'Adam' : 'Amee'}</span>
                {envKey === 'mine' && isMineShared && (
                  <Users className="w-2.5 h-2.5 text-emerald-300" />
                )}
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
                className="bg-transparent text-xs text-slate-200 font-semibold uppercase focus:outline-none px-1"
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
            {prevMonthData && prevMonthData.total > 0 && (
              <span
                className={`text-[10px] font-semibold inline-block mt-0.5 ${
                  monthDiff <= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {monthDiff === 0
                  ? `Same as ${prevMonthData.shortLabel}`
                  : monthDiff < 0
                  ? `↓ ${Math.abs(monthDiff).toLocaleString()} less vs ${prevMonthData.shortLabel}`
                  : `↑ ${monthDiff.toLocaleString()} more vs ${prevMonthData.shortLabel}`}
              </span>
            )}
          </div>
        </div>

        {monthlyBudget > 0 && (
          <div className="mt-2.5 pt-2 border-t border-slate-800">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-400">
                Budget:{' '}
                <strong className="text-slate-200">
                  {monthlyBudget.toLocaleString()}
                </strong>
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
                {pacing && (
                  <span className="text-slate-400 font-normal"> · {pacing}</span>
                )}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  budgetPercent >= 100
                    ? 'bg-rose-500'
                    : budgetPercent >= 80
                    ? 'bg-amber-400'
                    : ui.bar
                }`}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 mt-3 bg-slate-800 p-1 rounded-lg">
          <button
            onClick={() => setTab('log')}
            className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition ${
              tab === 'log'
                ? ui.tabActive
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Entries ({entries.length})
          </button>
          <button
            onClick={() => setTab('trends')}
            className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition ${
              tab === 'trends'
                ? ui.tabActive
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Trends
          </button>
          <button
            onClick={() => setTab('export')}
            className={`flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-md transition ${
              tab === 'export'
                ? ui.tabActive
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
          {errorBanner && (
            <div className="mb-2 flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-xs px-3 py-2 rounded-lg">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="text-rose-500 hover:text-rose-700">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {duplicateWarning && (
            <div className="mb-2 flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-2 rounded-lg">
              <span className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                <span className="truncate">{duplicateWarning}</span>
              </span>
              <button type="button" onClick={() => setDuplicateWarning(null)} className="text-amber-600 hover:text-amber-800 shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {(entries.length > 0 || searchAllMonths) && (
            <div className="flex items-center gap-1.5 mb-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search items or date (e.g. eggs, Dec 18)..."
                  className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-8 py-1.5 text-base text-slate-800 placeholder:text-slate-400 focus:outline-none ${ui.focusBorder}"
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
              <button
                type="button"
                onClick={() => setSearchAllMonths((prev) => !prev)}
                title="Search across all months"
                className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  searchAllMonths
                    ? `${ui.activeBgSoft} ${ui.activeText} ${ui.activeBorderSoft}`
                    : 'bg-white text-slate-500 border-slate-200 hover:text-slate-700'
                }`}
              >
                All mo
              </button>
            </div>
          )}

          {lastBoughtMatch && (
            <div className={`${ui.activeBgSoft} border ${ui.activeBorderSoft} ${ui.activeText} text-xs px-3 py-1.5 rounded-lg mb-2 font-medium`}>
              {loadingAllEntries ? (
                'Searching all months...'
              ) : (
                <>
                  Last &ldquo;{searchQuery.trim()}&rdquo;:{' '}
                  <strong>{lastBoughtMatch.amount.toLocaleString()}</strong> on{' '}
                  <strong>{formatEntryDateFull(lastBoughtMatch.entry_date)}</strong> (
                  {lastBoughtMatch.month_key})
                </>
              )}
            </div>
          )}

          {searchQuery.trim() !== '' && (
            <div className="flex items-center justify-between bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-1.5 rounded-lg mb-2.5">
              <span>
                Found <strong>{filteredEntries.length}</strong>{' '}
                {filteredEntries.length === 1 ? 'trip' : 'trips'}
                {searchAllMonths ? ' (all months)' : ''}
              </span>
              <span className="font-bold tabular-nums">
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
                Tap the + button below to add items, or add via your Shortcut.
              </p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="text-center py-10 px-4 bg-white rounded-xl border border-slate-200">
              <p className="text-sm text-slate-500">
                No items matching &ldquo;{searchQuery}&rdquo;
              </p>
            </div>
          ) : (
<div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden">
              {filteredEntries.map((entry, idx) => {
                const realIndex = entries.findIndex((e) => e.id === entry.id);
                const isSearching = searchQuery.trim() !== '';
                const formattedShortDate = formatEntryDate(entry.entry_date);

                return (
                  <React.Fragment key={entry.id}>

                    <div className="relative overflow-hidden">
                      {editingId !== entry.id && (
                        <div className={`absolute inset-y-0 right-0 flex items-center justify-end pr-4 text-white text-xs font-bold w-full pointer-events-none transition-colors ${
                          swipingId === entry.id && swipeOffset <= -75 ? 'bg-rose-700' : 'bg-rose-600'
                        }`}>
                          <Trash2 className="w-4 h-4 mr-1" />
                          {swipingId === entry.id && swipeOffset <= -75 ? 'Release to Delete' : 'Delete'}
                        </div>
                      )}
                      <div
                        onTouchStart={(e) => {
                          if (editingId === entry.id || isSearching || e.touches.length !== 1) return;
                          touchStartRef.current = {
                            x: e.touches[0].clientX,
                            y: e.touches[0].clientY,
                            id: entry.id,
                          };
                          setSwipingId(entry.id);
                          setSwipeOffset(0);
                        }}
                        onTouchMove={(e) => {
                          if (!touchStartRef.current || touchStartRef.current.id !== entry.id || e.touches.length !== 1) return;
                          const dx = e.touches[0].clientX - touchStartRef.current.x;
                          const dy = e.touches[0].clientY - touchStartRef.current.y;
                          if (Math.abs(dy) > Math.abs(dx) && Math.abs(swipeOffset) < 10) {
                            touchStartRef.current = null;
                            setSwipingId(null);
                            setSwipeOffset(0);
                            return;
                          }
                          if (dx < 0) {
                            setSwipeOffset(Math.max(dx, -110));
                          } else {
                            setSwipeOffset(0);
                          }
                        }}
                        onTouchCancel={() => {
                          touchStartRef.current = null;
                          setSwipingId(null);
                          setSwipeOffset(0);
                        }}
                        onTouchEnd={() => {
                          if (touchStartRef.current && touchStartRef.current.id === entry.id) {
                            if (swipeOffset <= -75) {
                              deleteEntryWithUndo(entry, realIndex);
                            }
                          }
                          touchStartRef.current = null;
                          setSwipingId(null);
                          setSwipeOffset(0);
                        }}
                        style={{
                          transform:
                            swipingId === entry.id && swipeOffset < 0
                              ? `translateX(${swipeOffset}px)`
                              : 'translateX(0px)',
                          transition:
                            swipingId === entry.id ? 'none' : 'transform 180ms ease-out',
                        }}
                        className={`relative z-10 p-2.5 flex items-start gap-2 ${
                          editingId === entry.id ? `${ui.activeBgSoft}` : 'bg-white'
                        }`}
                      >
                      <span className="w-6 shrink-0 pt-1 text-center text-xs font-bold text-slate-400 tabular-nums">
                        {isSearching ? idx + 1 : realIndex + 1}
                      </span>

                      {editingId === entry.id ? (
                        <div className="min-w-0 flex-1 flex flex-col gap-2">
                          <input
                            type="text"
                            value={editItems}
                            onChange={(e) => setEditItems(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveEdit(entry.id); } else if (e.key === 'Escape') { setEditingId(null); } }}
                            placeholder="Items"
                            className={`w-full min-w-0 bg-white border ${ui.activeBorderSoft} ${ui.focusBorder} rounded-md px-2.5 py-1.5 text-base text-slate-900 focus:outline-none`}
                          />
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <input
                              type="number"
                              inputMode="decimal"
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveEdit(entry.id); } else if (e.key === 'Escape') { setEditingId(null); } }}
                              placeholder="Amount"
                              className={`w-24 min-w-0 bg-white border ${ui.activeBorderSoft} ${ui.focusBorder} rounded-md px-2 py-1.5 text-base font-semibold text-slate-900 tabular-nums focus:outline-none`}
                            />
                            <input
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              aria-label="Entry date"
                              className={`min-w-0 bg-white border ${ui.activeBorderSoft} ${ui.focusBorder} rounded-md px-2 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none`}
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
                                    disabled={
                                      realIndex === entries.length - 1 || isReordering
                                    }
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
                                className={`flex items-center gap-1 ${ui.btnPrimary} disabled:opacity-50 px-2.5 py-1.5 rounded-md text-xs font-semibold shadow-sm active:scale-95`}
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

                          {(searchAllMonths && isSearching || formattedShortDate) && (
                            <div className="shrink-0 pt-1 flex items-center gap-1">
                              {searchAllMonths && isSearching && (
                                <span className={`px-1.5 py-0.5 rounded ${ui.activeBgSoft} border ${ui.activeBorderSoft} text-[9px] font-bold ${ui.activeText} uppercase leading-none`}>
                                  {formatShortMonth(entry.month_key)}
                                </span>
                              )}
                              {formattedShortDate && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSearchQuery(formattedShortDate);
                                  }}
                                  className={`px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-500 leading-none transition ${envKey === 'mine' ? 'hover:bg-emerald-100 hover:text-emerald-700' : 'hover:bg-violet-100 hover:text-violet-700'}`}
                                  title="Tap to filter by this date"
                                >
                                  {formattedShortDate}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Amount */}
                          <div
                            onClick={() => startEdit(entry)}
                            className="shrink-0 pt-0.5 text-sm font-bold text-slate-900 tabular-nums cursor-pointer"
                          >
                            {entry.amount.toLocaleString()}
                          </div>

                          <button
                            type="button"
                            onClick={() => startEdit(entry)}
                            className="hidden sm:inline-flex shrink-0 p-1.5 text-slate-400 hover:text-slate-600"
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
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </main>
      )}

      {tab === 'trends' && (
        <main className="flex-1 px-3 pt-3 space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Month Comparison
              </h2>
              {monthDiffPercent !== null && (
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    monthDiff <= 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {monthDiff === 0
                    ? '0%'
                    : `${monthDiff > 0 ? '+' : ''}${monthDiffPercent}%`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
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

              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                <span className="text-[11px] font-medium text-slate-500 block">
                  {formatMonthLabel(prevMonthKey)}
                </span>
                <span className="text-lg font-extrabold text-slate-700 tabular-nums mt-0.5 block">
                  {prevMonthData ? prevMonthData.total.toLocaleString() : '—'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {prevMonthData
                    ? `${prevMonthData.count} ${
                        prevMonthData.count === 1 ? 'trip' : 'trips'
                      }`
                    : 'No data'}
                </span>
              </div>
            </div>

            {prevMonthData && prevMonthData.total > 0 && (
              <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between">
                <span>Difference vs {prevMonthData.shortLabel}:</span>
                <span
                  className={`font-bold tabular-nums ${
                    monthDiff <= 0 ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {monthDiff === 0
                    ? '0'
                    : monthDiff < 0
                    ? `-${Math.abs(monthDiff).toLocaleString()} (Saved)`
                    : `+${monthDiff.toLocaleString()} (Higher)`}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                Avg Per Trip
              </span>
              <span className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                {avgPerTrip.toLocaleString()}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                6-Month Avg
              </span>
              <span className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                {sixMonthAverage.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                6-Month Spending Trend
              </h2>
              <span className="text-[11px] text-slate-400">Tap bar to open</span>
            </div>

            {loadingTrends && trendMonths.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Loading trend data...
              </div>
            ) : (
              <div className="space-y-3">
                {trendMonths.map((item) => {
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
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span
                          className={`font-semibold ${
                            isSelected ? ui.activeText : 'text-slate-700'
                          }`}
                        >
                          {item.label}
                          <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                            {item.count} {item.count === 1 ? 'trip' : 'trips'}
                          </span>
                          {monthlyBudget > 0 && item.total > monthlyBudget && (
                            <span className="ml-1.5 text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-bold">
                              Over
                            </span>
                          )}
                          {isSelected && (
                            <span className={`ml-1.5 text-[10px] ${ui.activeBgSoft} ${ui.activeText} border ${ui.activeBorderSoft} px-1.5 py-0.5 rounded font-bold`}>
                              Selected
                            </span>
                          )}
                        </span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {item.total.toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isSelected
                              ? ui.bar
                              : `bg-slate-400 ${envKey === 'mine' ? 'group-hover:bg-emerald-500' : 'group-hover:bg-violet-500'}`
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
        <main className="flex-1 px-2.5 sm:px-3 pt-3">
          <div className="grid grid-cols-4 gap-1.5 bg-slate-200/80 p-1 rounded-xl mb-3">
            {(Object.keys(EXPORT_THEMES) as ExportThemeKey[]).map((key) => {
              const item = EXPORT_THEMES[key];
              const active = exportTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectTheme(key)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                  <span className="truncate">{item.name}</span>
                </button>
              );
            })}
          </div>

          <button
            onClick={handleShareOrDownloadImage}
            disabled={isExporting || entries.length === 0}
            className={`w-full mb-2 ${ui.btnPrimary} disabled:bg-slate-300 font-semibold py-3 px-4 rounded-xl shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition`}
          >
            <Share className="w-4 h-4" />
            {isExporting ? 'Generating Image...' : 'Save to iPhone Photos / Share'}
          </button>
          <div className="flex items-center gap-2 mb-2.5">
            <button
              type="button"
              onClick={() => setShowExportIndex((prev) => !prev)}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition ${
                showExportIndex
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Row # {showExportIndex ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setShowExportDates((prev) => !prev)}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition ${
                showExportDates
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Dates {showExportDates ? 'On' : 'Off'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 mb-3.5">
            <button
              type="button"
              onClick={() => handleCopyExport('text')}
              disabled={entries.length === 0}
              className="py-2 px-3 rounded-xl bg-white border border-slate-300 disabled:opacity-40 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedFormat === 'text' ? 'Copied Text' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() => handleCopyExport('csv')}
              disabled={entries.length === 0}
              className="py-2 px-3 rounded-xl bg-white border border-slate-300 disabled:opacity-40 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedFormat === 'csv' ? 'Copied CSV' : 'Copy CSV'}
            </button>
          </div>

          <div
            ref={exportCardRef}
            className={`w-full rounded-2xl overflow-hidden ${t.outerCanvas}`}
          >
            <div className={t.card}>
              <div className={t.banner}>
                <div className={t.brand}>HOMEKART</div>
                <div className={`${t.month} uppercase tracking-wide`}>
                  {formatMonthLabel(monthKey)}
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className={t.theadRow}>
                    {showExportIndex && <th className={t.thIndex}>#</th>}
                    <th className={t.thItems}>Items</th>
                    <th className={t.thAmount}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, index) => {
                    const shortDt = showExportDates ? formatEntryDate(entry.entry_date) : null;
                    return (
                      <tr
                        key={entry.id}
                        className={index % 2 === 0 ? t.trEven : t.trOdd}
                      >
                        {showExportIndex && <td className={t.tdIndex}>{index + 1}</td>}
                        <td className={t.tdItems}>
                          {entry.items}
                          {shortDt && (
                            <span className="ml-1.5 text-[10px] font-normal opacity-60">
                              {shortDt}
                            </span>
                          )}
                        </td>
                        <td className={`${t.tdAmount} whitespace-nowrap`}>
                          {entry.amount.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className={t.tfootRow}>
                    <td colSpan={showExportIndex ? 2 : 1} className={t.tfootLabel}>
                      Total
                    </td>
                    <td className={`${t.tfootAmount} whitespace-nowrap`}>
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
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center justify-between gap-3">
          <span className="text-xs truncate">
            Deleted <strong>{deletedBackup.entry.items}</strong>
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className={`shrink-0 flex items-center gap-1 ${ui.btnPrimary} text-xs font-bold px-3 py-1.5 rounded-lg active:scale-95 transition`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </button>
        </div>
      )}

      {tab === 'log' && (
        <button
          type="button"
          onClick={() => setShowQuickAdd(true)}
          aria-label="Add expense"
          className={`fixed bottom-5 right-5 z-30 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center active:scale-95 transition ${ui.btnPrimary}`}
        >
          <Plus className="w-7 h-7" />
        </button>
      )}

      {showQuickAdd && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center"
          onClick={() => setShowQuickAdd(false)}
        >
          <div
            className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-4 pb-6 sm:pb-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Quick Add ({ui.name})
              </h2>
              <button
                type="button"
                onClick={() => setShowQuickAdd(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickAdd} className="flex gap-1.5">
              <input
                ref={quickInputRef}
                type="text"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder="e.g. Eggs, chicken 210"
                className={`min-w-0 flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none ${ui.focusBorder} shadow-sm`}
              />
              <button
                type="submit"
                disabled={!parseSmartLine(resolveQuickDate(quickInput, monthKey).cleaned)}
                className={`shrink-0 ${ui.btnIcon} px-4 rounded-xl font-semibold flex items-center justify-center shadow-sm active:scale-95 transition`}
                aria-label="Add item"
              >
                <Plus className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowQuickAdd(false);
                  setShowPasteModal(true);
                }}
                className="shrink-0 bg-slate-200 hover:bg-slate-300 text-slate-700 px-3.5 rounded-xl flex items-center justify-center transition"
                title="Paste from Apple Notes"
              >
                <ClipboardPaste className="w-4 h-4" />
              </button>
            </form>

            {quickPreview && (
              <div className={`inline-flex items-center gap-1.5 ${ui.activeBgSoft} border ${ui.activeBorderSoft} ${ui.activeText} text-[11px] font-medium px-2.5 py-1 rounded-full`}>
                <span className="font-bold">Parsed:</span>
                <span className="truncate max-w-[180px]">{quickPreview.items}</span>
                <span>·</span>
                <span className="font-bold tabular-nums">{quickPreview.amount.toLocaleString()}</span>
                {quickPreview.dateLabel && (
                  <>
                    <span>·</span>
                    <span>{quickPreview.dateLabel}</span>
                  </>
                )}
              </div>
            )}

            {frequentStaples.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {frequentStaples.map((staple) => (
                  <button
                    key={staple}
                    type="button"
                    onClick={() => handleStapleTap(staple)}
                    className={`shrink-0 ${ui.chip} text-xs font-medium px-2.5 py-1 rounded-full active:scale-95 transition`}
                  >
                    + {staple}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={saveBudget}
            className="bg-white w-full max-w-md rounded-2xl p-4 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Settings</h2>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="pb-2 border-b border-slate-100 space-y-2.5">
              <span className="block text-xs font-bold text-slate-700">
                Active Environment
              </span>
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleSwitchEnv('mine')}
                  className={`py-1.5 px-3 rounded-lg text-xs font-bold transition ${
                    envKey === 'mine'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Adam (Emerald)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchEnv('spouse')}
                  className={`py-1.5 px-3 rounded-lg text-xs font-bold transition ${
                    envKey === 'spouse'
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Amee (Violet)
                </button>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <span className="block text-xs font-bold text-slate-700">
                    Share &ldquo;Adam&rdquo; Environment
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Allow Amee to view &amp; edit your list
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMineShared((prev) => !prev)}
                  aria-pressed={isMineShared}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                    isMineShared ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      isMineShared ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {envKey === 'mine' && (
                <div className="pt-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    Adam Environment PIN (Optional)
                  </label>
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    Leave blank to disable. When set and sharing is off, switching from Amee to Adam requires this PIN.
                  </p>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="4–6 digits (optional)"
                    className="w-full border border-slate-300 rounded-xl p-2 text-sm text-slate-900 tracking-widest focus:outline-none focus:border-emerald-600"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Monthly Budget ({ui.name})
              </label>
              <p className="text-[11px] text-slate-500 mb-2">
                Synced across your iPhone and PC. Leave blank or 0 to hide the
                budget bar.
              </p>
              <input
                ref={budgetInputRef}
                type="number"
                inputMode="decimal"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                placeholder="e.g. 3000"
                className={`w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none ${ui.focusBorder}`}
              />
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pinned Quick-Add Staples
              </label>
              <p className="text-[11px] text-slate-500 mb-2">
                Comma-separated items pinned to the front of your chip bar.
              </p>
              <input
                type="text"
                value={pinnedStaplesInput}
                onChange={(e) => setPinnedStaplesInput(e.target.value)}
                placeholder="e.g. Eggs, Milk, Chicken, Bread"
                className={`w-full border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900 focus:outline-none ${ui.focusBorder}`}
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="block text-xs font-bold text-slate-700">
                    Recycle Bin Icon
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Auto-hide when empty
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleAutoHideBin}
                  aria-pressed={autoHideBinIcon}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                    autoHideBinIcon ? ui.toggleOn : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      autoHideBinIcon ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  fetchTrash();
                  setConfirmDeleteId(null);
                  setConfirmEmptyTrash(false);
                  setShowTrashModal(true);
                }}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Open Recycle Bin ({trashedEntries.length})
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="block text-xs font-bold text-slate-700 mb-2">
                Default Export Theme
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(EXPORT_THEMES) as ExportThemeKey[]).map((key) => {
                  const item = EXPORT_THEMES[key];
                  const active = exportTheme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectTheme(key)}
                      className={`py-1.5 px-1 rounded-full text-[11px] font-semibold border transition ${
                        active
                          ? `${ui.btnPrimary} border-transparent`
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingBudget}
              className={`w-full py-2.5 rounded-xl ${ui.btnPrimary} disabled:opacity-50 text-sm font-semibold shadow`}
            >
              {savingBudget ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        </div>
      )}

      {showTrashModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 shadow-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-slate-900">
                Recycle Bin ({trashedEntries.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowTrashModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-2">
              Deleted entries are excluded from monthly totals, budgets, and
              6-month trends.
            </p>

            <div className="flex items-center gap-1.5 mb-2.5">
              <select
                value={trashFilterMonth}
                onChange={(e) => setTrashFilterMonth(e.target.value)}
                className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 bg-white"
              >
                <option value="ALL">All months</option>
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
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-600"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {loadingTrash ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Loading deleted entries...
                </div>
              ) : trashedEntries.filter((e) => trashFilterMonth === 'ALL' || e.month_key === trashFilterMonth).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Recycle Bin is empty.
                </div>
              ) : (
                trashedEntries
                  .filter((e) => trashFilterMonth === 'ALL' || e.month_key === trashFilterMonth)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {item.items}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {item.month_key} • {item.amount.toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRestoreEntry(item.id)}
                          className={`px-2.5 py-1 rounded-lg ${ui.btnPrimary} text-xs font-semibold flex items-center gap-1`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </button>
                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => handlePermanentDelete(item.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete forever"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
              )}
            </div>

            <div className="flex gap-2 mt-3">
              {trashedEntries.length > 0 && (
                confirmEmptyTrash ? (
                  <button
                    type="button"
                    onClick={handleEmptyTrash}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 text-xs font-semibold text-white"
                  >
                    Confirm Empty Bin
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(true)}
                    className="flex-1 py-2.5 rounded-xl border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Empty Bin
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setShowTrashModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold"
              >
                Close
              </button>
            </div>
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
              ref={pasteTextareaRef}
              rows={7}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`Apples, banana, noodles 87\nHoney, yoghurt 122\nButter 40`}
              className={`w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none ${ui.focusBorder}`}
            />
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => setShowPasteModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleBulkPaste}
                className={`flex-1 py-2.5 rounded-xl ${ui.btnPrimary} text-sm font-semibold shadow`}
              >
                Import Lines
              </button>
            </div>
          </div>
        </div>
      )}
      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleUnlockMine}
            className="bg-white w-full max-w-xs rounded-2xl p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-emerald-600" />
                Enter Adam&apos;s PIN
              </h2>
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pinEntry}
              onChange={(e) => {
                setPinEntry(e.target.value.replace(/\D/g, ''));
                setPinError(null);
              }}
              placeholder="••••"
              className="w-full border border-slate-300 rounded-xl p-2.5 text-center text-xl tracking-[0.4em] text-slate-900 focus:outline-none focus:border-emerald-600"
            />
            {pinError && (
              <p className="text-xs font-semibold text-rose-600 text-center">
                {pinError}
              </p>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
