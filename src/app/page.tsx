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

