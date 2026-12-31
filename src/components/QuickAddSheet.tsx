'use client';

import { figure } from '@/lib/money';
import React, { useEffect, useState } from 'react';
import { Plus, ClipboardPaste } from 'lucide-react';
import { CategoryPills, LimitHint } from '@/components/CategoryPicker';
import { AddFrame } from '@/components/SpendingParts';
import { choicesFor, type Category } from '@/lib/categories';
import { pricesFor, type LastPrice } from '@/lib/prices';
import { suggestCategory } from '@/lib/suggest-category';
import { getMaldivesDateKey, parseSmartLine } from '@/lib/supabase';

/** With the year when it wasn't this year. */
function formatPriceDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.slice(0, 4) === getMaldivesDateKey().slice(0, 4) ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
}

interface QuickAddSheetProps {
  /** Always open beside the entries, as on a PC, instead of over them. */
  panel?: boolean;
  envKey: string;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Changes when something is added, so last prices are looked up again. */
  entryCount: number;
  ui: {
    name: string;
    btnIcon: string;
    chip: string;
    focusBorder: string;
    activeText: string;
    activeBgSoft: string;
    activeBorderSoft: string;
  };
  quickInput: string;
  setQuickInput: (v: string) => void;
  quickInputRef: React.Ref<HTMLInputElement>;
  monthKey: string;
  resolveQuickDate: (
    raw: string,
    monthKey: string
  ) => { cleaned: string; entryDate: string | null };
  quickPreview: { items: string; amount: number; dateLabel: string | null } | null;
  frequentStaples: string[];
  onStapleTap: (staple: string) => void;
  /** Gets the category too, which may be the suggested one. */
  onSubmit: (e: React.FormEvent, category: string | null) => void;
  onClose: () => void;
  /** Left out when offline, where pasting is not available. */
  onOpenPaste?: () => void;
  categories: Category[];
  /** What was spent in this month, or null when that isn't known. */
  spending: Array<{ type?: string; amount: number }> | null;
  /** The one chosen for what is being added, null for none, or undefined to suggest one. */
  category: string | null | undefined;
  onCategory: (id: string | null) => void;
  error: string | null;
  saving: boolean;
}

export default function QuickAddSheet({
  panel = false,
  envKey,
  apiFetch,
  entryCount,
  ui,
  quickInput,
  setQuickInput,
  quickInputRef,
  monthKey,
  resolveQuickDate,
  quickPreview,
  frequentStaples,
  onStapleTap,
  onSubmit,
  onClose,
  onOpenPaste,
  categories,
  spending,
  category,
  onCategory,
  error,
  saving,
}: QuickAddSheetProps) {
  const [found, setFound] = useState<{
    envKey: string;
    prices: Record<string, LastPrice>;
    learned: Record<string, string>;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await apiFetch(`/api/prices?env=${envKey}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const json = await res.json();
        if (res.ok && json.prices) {
          setFound({ envKey, prices: json.prices, learned: json.learned ?? {} });
        }
      } catch {
        // Only a hint, so nothing to report.
      }
    })();
    return () => controller.abort();
  }, [apiFetch, envKey, entryCount]);

  const typed = resolveQuickDate(quickInput, monthKey).cleaned;
  const lastPrices =
    // Never show one list's prices on another.
    found?.envKey === envKey ? pricesFor(parseSmartLine(typed)?.items ?? typed, found.prices) : [];

  /** What they chose, or until then, what fits what is typed. */
  const chosen =
    category === undefined
      ? suggestCategory(
          parseSmartLine(typed)?.items ?? typed,
          found?.envKey === envKey ? found.learned : {},
          categories
        )
      : category;

  return (
    <AddFrame name={ui.name} panel={panel} onClose={onClose}>
      <form onSubmit={(e) => onSubmit(e, chosen)} className="flex gap-1.5">
        <input
          ref={quickInputRef}
          data-add-box={panel || undefined}
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder="e.g. Eggs, chicken 210"
          className={`min-w-0 flex-1 bg-ui-50 border border-ui-300 rounded-xl py-2.5 ${panel ? 'px-2.5 text-sm' : 'px-3 text-base'} text-ui-900 placeholder:text-ui-400 focus:outline-none ${ui.focusBorder} shadow-sm`}
        />
        <button
          type="submit"
          disabled={saving || !parseSmartLine(typed)}
          className={`shrink-0 ${ui.btnIcon} px-4 rounded-xl font-semibold flex items-center justify-center shadow-sm active:scale-95 transition`}
          aria-label="Add item"
        >
          <Plus className="w-5 h-5" />
        </button>
        {onOpenPaste && (
          <button
            type="button"
            onClick={onOpenPaste}
            className="shrink-0 bg-ui-200 hover:bg-ui-300 text-ui-700 px-3.5 rounded-xl flex items-center justify-center transition"
            title="Paste from Apple Notes"
          >
            <ClipboardPaste className="w-4 h-4" />
          </button>
        )}
      </form>

      {choicesFor(categories, chosen).length > 0 && (
        <CategoryPills
          optional
          categories={categories}
          value={chosen}
          // The first tap on a suggested one keeps it.
          onChange={(next) => onCategory(category === undefined ? (next ?? chosen) : next)}
        />
      )}

      {spending && (
        <LimitHint
          categories={categories}
          value={chosen}
          items={spending}
          amount={parseSmartLine(typed)?.amount ?? 0}
        />
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}

      {quickPreview && (
        <div
          className={`inline-flex items-center gap-1.5 ${ui.activeBgSoft} border ${ui.activeBorderSoft} ${ui.activeText} text-[11px] font-medium px-2.5 py-1 rounded-full`}
        >
          <span className="font-bold">Parsed:</span>
          <span className="truncate max-w-[180px]">{quickPreview.items}</span>
          <span>·</span>
          <span className="font-bold tabular-nums">{figure(quickPreview.amount)}</span>
          {quickPreview.dateLabel && (
            <>
              <span>·</span>
              <span>{quickPreview.dateLabel}</span>
            </>
          )}
        </div>
      )}

      {lastPrices.length > 0 && (
        <ul aria-label="Last prices" className="space-y-0.5 text-xs text-ui-600">
          {lastPrices.map(({ items, amount, date }) => (
            <li key={items}>
              Last time: {items}{' '}
              <strong className="text-ui-900 tabular-nums">{figure(amount)}</strong>
              <span className="text-ui-500"> · {formatPriceDate(date)}</span>
            </li>
          ))}
        </ul>
      )}

      {frequentStaples.length > 0 && (
        <div
          className={`flex items-center gap-1.5 ${panel ? 'flex-wrap' : 'overflow-x-auto pb-1'}`}
        >
          {frequentStaples.map((staple) => (
            <button
              key={staple}
              type="button"
              onClick={() => onStapleTap(staple)}
              className={`shrink-0 ${ui.chip} text-xs font-medium px-2.5 py-1 rounded-full active:scale-95 transition`}
            >
              + {staple}
            </button>
          ))}
        </div>
      )}
    </AddFrame>
  );
}
