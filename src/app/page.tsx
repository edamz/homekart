'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { EXPORT_THEMES, THEME_LIST, type ThemeId } from '@/lib/themes';
import TrendsTab from '@/components/TrendsTab';
import {
  BudgetModal,
  BulkPasteModal,
  RecycleBinModal,
  type EntryItem,
} from '@/components/Modals';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<'list' | 'trends'>('list');
  const [entries, setEntries] = useState<EntryItem[]>([]);
  const [deletedEntries, setDeletedEntries] = useState<EntryItem[]>([]);
  const [budget, setBudget] = useState<number>(5000);
  const [themeId, setThemeId] = useState<ThemeId>('emerald');

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');

  const [binOpen, setBinOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);

  const loadEntries = useCallback(async () => {
    const [activeRes, trashRes] = await Promise.all([
      fetch('/api/entries', { cache: 'no-store' }),
      fetch('/api/entries?trashed=true', { cache: 'no-store' }),
    ]);
    if (activeRes.ok) {
      const data = await activeRes.json();
      setEntries(data.entries || []);
    }
    if (trashRes.ok) {
      const data = await trashRes.json();
      setDeletedEntries(data.entries || []);
    }
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title.trim(), amount: parseFloat(amount) || 0 }),
    });
    setTitle('');
    setAmount('');
    await loadEntries();
  };

  const handleSoftDelete = async (id: string) => {
    await fetch(`/api/entries?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadEntries();
  };

  const handleRestore = async (id: string) => {
    await fetch('/api/entries', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action: 'restore' }),
    });
    await loadEntries();
  };

  const handleBulkImport = async (items: Array<{ title: string; amount: number; category: string }>) => {
    await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    await loadEntries();
  };

  const totalSpent = entries.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const theme = EXPORT_THEMES[themeId];

  return (
    <main className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">HomeKart</h1>
            <p className="text-xs text-slate-500">Household expense & list manager</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPasteOpen(true)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Bulk Paste
            </button>
            <button
              onClick={() => setBudgetOpen(true)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Budget: MVR {budget.toFixed(0)}
            </button>
            <button
              onClick={() => setBinOpen(true)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Recycle Bin ({deletedEntries.length})
            </button>
          </div>
        </header>

        <div className="flex gap-2 border-b border-slate-200 pb-2">
          <button
            onClick={() => setActiveTab('list')}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
              activeTab === 'list' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            Entries
          </button>
          <button
            onClick={() => setActiveTab('trends')}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
              activeTab === 'trends' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            6-Month Trends
          </button>
        </div>

        {activeTab === 'list' ? (
          <div className="space-y-6">
            <form onSubmit={handleAddEntry} className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Item name"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                required
              />
              <input
                type="number"
                step="0.01"
                placeholder="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Add
              </button>
            </form>

            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Export Frame Theme</span>
              <div className="flex gap-1.5">
                {THEME_LIST.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setThemeId(t.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium border ${
                      themeId === t.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            <section className={theme.containerClass}>
              <div className={`flex items-center justify-between ${theme.headerClass}`}>
                <div>
                  <h2 className="text-lg font-bold">HomeKart Summary</h2>
                  <p className={`text-xs ${theme.mutedTextClass}`}>{entries.length} active items</p>
                </div>
                <div className="text-right">
                  <p className={`text-lg font-bold ${theme.accentClass}`}>MVR {totalSpent.toFixed(2)}</p>
                  <p className={`text-xs ${theme.mutedTextClass}`}>
                    of MVR {budget.toFixed(2)} budget
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {entries.length === 0 ? (
                  <p className={`text-center py-6 text-sm ${theme.mutedTextClass}`}>
                    No entries yet. Add one above or use Bulk Paste.
                  </p>
                ) : (
                  entries.map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between ${theme.cardClass}`}
                    >
                      <div>
                        <p className={`text-sm font-medium ${theme.textClass}`}>{entry.title}</p>
                        <p className={`text-xs ${theme.mutedTextClass}`}>
                          {new Date(entry.created_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-sm font-semibold ${theme.accentClass}`}>
                          MVR {Number(entry.amount).toFixed(2)}
                        </span>
                        <button
                          onClick={() => handleSoftDelete(entry.id)}
                          className="text-xs text-rose-500 hover:text-rose-700"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className={theme.footerClass}>
                Generated with HomeKart • {theme.name} theme
              </div>
            </section>
          </div>
        ) : (
          <TrendsTab currency="MVR" />
        )}
      </div>

      <RecycleBinModal
        open={binOpen}
        onClose={() => setBinOpen(false)}
        deletedEntries={deletedEntries}
        onRestore={handleRestore}
      />
      <BudgetModal
        open={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        currentBudget={budget}
        onSave={setBudget}
      />
      <BulkPasteModal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onImport={handleBulkImport}
      />
    </main>
  );
}
