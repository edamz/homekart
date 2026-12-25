'use client';

import React from 'react';
import { Plus, X, ClipboardPaste } from 'lucide-react';
import AddPanel, { AddKeyHint } from '@/components/AddPanel';
import { parseSmartLine } from '@/lib/supabase';

interface QuickAddSheetProps {
  /** Always open beside the entries, as on a PC, instead of over them. */
  panel?: boolean;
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
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  /** Left out when offline, where pasting is not available. */
  onOpenPaste?: () => void;
  error: string | null;
  saving: boolean;
}

export default function QuickAddSheet({
  panel = false,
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
  error,
  saving,
}: QuickAddSheetProps) {
  const content = (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-ui-900">Quick Add ({ui.name})</h2>
        {panel ? (
          <AddKeyHint />
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ui-400 hover:text-ui-600"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <form onSubmit={onSubmit} className="flex gap-1.5">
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
          disabled={saving || !parseSmartLine(resolveQuickDate(quickInput, monthKey).cleaned)}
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
    </>
  );

  if (panel) return <AddPanel>{content}</AddPanel>;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-ui-0 w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-4 pb-6 sm:pb-4 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-ui-300 rounded-full mx-auto sm:hidden" />
        {content}
      </div>
    </div>
  );
}
