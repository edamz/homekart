'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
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

export default function HomeKartApp() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [monthKey, setMonthKey] = useState<string>(getMaldivesMonthKey);
  const [tab, setTab] = useState<'log' | 'export'>('log');
  const [quickInput, setQuickInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItems, setEditItems] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const exportCardRef = useRef<HTMLDivElement>(null);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/entries?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.entries)) {
        setEntries(json.entries.map((row: Entry) => ({ ...row, amount: Number(row.amount) })));
      }
    } catch (e) {
      console.error('Failed to fetch entries', e);
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  const totalAmount = entries.reduce((sum, item) => sum + item.amount, 0);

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
        setEntries((prev) => [...prev, { ...json.entry, amount: Number(json.entry.amount) }]);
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
          ...json.entries.map((row: Entry) => ({ ...row, amount: Number(row.amount) })),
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

  const deleteEntry = async (entry: Entry) => {
    const confirmed = window.confirm(
      `Delete "${entry.items}" (${entry.amount.toLocaleString()})?`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/entries?id=${encodeURIComponent(entry.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setEntries((prev) => prev.filter((item) => item.id !== entry.id));
        if (editingId === entry.id) setEditingId(null);
      }
    } catch (err) {
      console.error('Delete failed', err);
    }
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
                onClick={fetchEntries}
                className="text-slate-400 hover:text-emerald-400 transition"
                title="Refresh entries"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="bg-transparent text-xs text-slate-300 font-medium focus:outline-none mt-0.5"
            />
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

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-2 mt-3 bg-slate-800 p-1 rounded-lg">
          <button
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

      {/* TAB 1: Compact Entry & List */}
      {tab === 'log' && (
        <main className="flex-1 px-3 pt-3">
          <form onSubmit={handleQuickAdd} className="flex gap-1.5 mb-3">
            <input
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

          {loading ? (
            <div className="text-center py-12 text-xs text-slate-400">
              Loading entries...
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-14 px-4 bg-white rounded-xl border border-dashed border-slate-300">
              <p className="text-sm font-medium text-slate-600">
