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
    if (editingId) return; // Avoid disrupting active edits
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
    const interval = setInterval(silentRefresh, 10000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [silentRefresh]);

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

  // Filtered entries for instant item search
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.items.toLowerCase().includes(q));
  }, [entries, searchQuery]);

  const filteredTotal = useMemo(
    () => filteredEntries.reduce((sum, item) => sum + item.amount, 0),
    [filteredEntries]
  );

  // Extract top 6 frequent staple keywords from current entries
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

  // Swap two adjacent rows and persist their order by swapping their created_at / content
  const moveEntry = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= entries.length) return;

    const currentEntry = entries[index];
    const targetEntry = entries[targetIndex];

    // Optimistically swap in UI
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

    // Persist swapped values to existing row IDs so created_at ordering stays exact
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

  // Delete with 5-second Undo Toast
  const deleteEntryWithUndo = async (entry: Entry, index: number) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

