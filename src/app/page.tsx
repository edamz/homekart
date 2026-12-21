'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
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
import { ExportTheme, THEME_CONFIG } from '@/lib/themes';
import TrendsTab from '@/components/TrendsTab';
import ExportTab from '@/components/ExportTab';
import { TrashModal, BudgetModal, PasteModal } from '@/components/AppModals';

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

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('homekart_export_theme') as ExportTheme | null;
      if (savedTheme && THEME_CONFIG[savedTheme]) {
        setExportTheme(savedTheme);
      }
    } catch {}
  }, []);

  const handleSelectTheme = (theme: ExportTheme) => {
    setExportTheme(theme);
    try {
      localStorage.setItem('homekart_export_theme', theme);
    } catch {}
  };

  const buildSig = (list: Entry[]) =>
    list.map((e) => `${e.id}:${e.items}:${Number(e.amount)}`).join('|');

  const fetchBudget = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      const json = await res.json();
      if (res.ok && typeof json.monthly_budget === 'number') {
        lastBudgetRef.current = json.monthly_budget;
        setMonthlyBudget(json.monthly_budget);
      }
    } catch {}
  }, []);

  const fetchTrash = useCallback(async (force = false) => {
    try {
      const res = await fetch('/api/entries?trash=true');
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        const normalized: Entry[] = json.entries.map((r: Entry) => ({
          ...r,
          amount: Number(r.amount),
        }));
        const sig = buildSig(normalized);
        if (force || sig !== lastTrashSigRef.current) {
          lastTrashSigRef.current = sig;
          setTrashEntries(normalized);
        }
      }
    } catch {}
  }, []);

  const fetchTrends = useCallback(async (targetMonth: string) => {
    setLoadingTrends(true);
    try {
      const res = await fetch(`/api/trends?month=${encodeURIComponent(targetMonth)}`);
      const json = await res.json();
      if (res.ok && json.totals) setTrendTotals(json.totals);
    } catch {} finally {
      setLoadingTrends(false);
    }
  }, []);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        const normalized: Entry[] = json.entries.map((r: Entry) => ({
          ...r,
          amount: Number(r.amount),
        }));
        lastEntriesSigRef.current = buildSig(normalized);
        setEntries(normalized);
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [monthKey]);

  const silentRefresh = useCallback(async () => {
    if (editingId || isReordering) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

    try {
      const [eRes, sRes, tRes] = await Promise.all([
        fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`),
        fetch('/api/settings'),
        fetch('/api/entries?trash=true'),
      ]);

      let changed = false;

      if (eRes.ok) {
        const j = await eRes.json();
        if (Array.isArray(j.entries)) {
          const norm: Entry[] = j.entries.map((r: Entry) => ({
            ...r,
            amount: Number(r.amount),
          }));
          const sig = buildSig(norm);
          if (sig !== lastEntriesSigRef.current) {
            lastEntriesSigRef.current = sig;
            setEntries(norm);
            changed = true;
          }
        }
      }

      if (sRes.ok) {
        const sj = await sRes.json();
        if (
          typeof sj.monthly_budget === 'number' &&
          sj.monthly_budget !== lastBudgetRef.current
        ) {
          lastBudgetRef.current = sj.monthly_budget;
          setMonthlyBudget(sj.monthly_budget);
        }
      }

      if (tRes.ok) {
        const tj = await tRes.json();
        if (Array.isArray(tj.entries)) {
          const normT: Entry[] = tj.entries.map((r: Entry) => ({
            ...r,
            amount: Number(r.amount),
          }));
          const tSig = buildSig(normT);
          if (tSig !== lastTrashSigRef.current) {
            lastTrashSigRef.current = tSig;
            setTrashEntries(normT);
          }
        }
      }

      if (changed) fetchTrends(monthKey);
    } catch {}
  }, [monthKey, editingId, isReordering, fetchTrends]);

  useEffect(() => {
    fetchEntries();
    fetchBudget();
    fetchTrends(monthKey);
    fetchTrash(true);
  }, [fetchEntries, fetchBudget, fetchTrends, fetchTrash, monthKey]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') silentRefresh();
    };
    document.addEventListener('visibilitychange', onVis);
    const interval = setInterval(silentRefresh, 10000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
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
    const active = last6MonthKeys.map((k) => trendTotals[k]?.total || 0).filter((v) => v > 0);
    return active.length > 0
      ? Math.round(active.reduce((a, b) => a + b, 0) / active.length)
      : 0;
  }, [last6MonthKeys, trendTotals]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? entries.filter((e) => e.items.toLowerCase().includes(q)) : entries;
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
