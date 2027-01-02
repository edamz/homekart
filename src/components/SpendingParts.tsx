'use client';

import AmountInput from '@/components/AmountInput';
import { figure } from '@/lib/money';
import React, { useEffect, useRef } from 'react';
import { Plus, Repeat, RotateCcw, Search, X, Trash2 } from 'lucide-react';
import AddPanel, { AddKeyHint } from '@/components/AddPanel';
import ItemBox from '@/components/ItemBox';
import {
  dateClass,
  fieldClass,
  labelClass,
  mainButton,
  plainButton,
  Problem,
  type Look,
} from '@/components/TripForm';
import { useScrollingDown } from '@/lib/use-scroll';
import { useWide } from '@/lib/use-wide';

// What every list of spending has in common, so a monthly and a short-term budget look and work the same.

export const rowBinClass =
  'shrink-0 -my-1.5 -mr-1 px-2.5 py-[11px] text-ui-400 hover:text-rose-600 dark:hover:text-rose-200';

export function SearchBox({
  value,
  onChange,
  ui,
}: {
  value: string;
  onChange: (value: string) => void;
  ui: Pick<Look, 'focusBorder'>;
}) {
  return (
    <div className="relative flex-1 min-w-0">
      <Search className="w-3.5 h-3.5 text-ui-400 absolute left-3 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search"
        aria-label="Search items, amounts or dates"
        className={`w-full bg-ui-0 border border-ui-200 rounded-lg pl-8 pr-8 py-1.5 text-base text-ui-800 placeholder:text-ui-400 focus:outline-none ${ui.focusBorder}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear Search"
          className="absolute right-0 top-1/2 -translate-y-1/2 p-2.5 text-ui-400 hover:text-ui-600"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

/** How many a search found and what they come to. */
export function FoundBar({
  count,
  total,
  note = '',
}: {
  count: number;
  total: number;
  note?: string;
}) {
  return (
    <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-300 text-xs px-3 py-1.5 rounded-lg mb-2.5">
      <span>
        Found <strong>{count}</strong> {count === 1 ? 'item' : 'items'}
        {note}
      </span>
      <span className="font-bold tabular-nums">Subtotal: {figure(total)}</span>
    </div>
  );
}

/** Shown for a moment after something is deleted. */
export function UndoBar({
  name,
  ui,
  onUndo,
}: {
  name: string;
  ui: Pick<Look, 'btnPrimary'>;
  onUndo: () => void;
}) {
  return (
    <div className="pinned fixed bottom-24 left-1/2 pc:bottom-8 pc:left-[calc(50%+10rem)] -translate-x-1/2 z-40 w-[92%] max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center justify-between gap-3">
      <span className="text-xs truncate">
        Deleted <strong>{name}</strong>
      </span>
      <button
        type="button"
        onClick={onUndo}
        className={`shrink-0 flex items-center gap-1 ${ui.btnPrimary} text-xs font-bold px-3 py-1.5 rounded-lg active:scale-95 transition`}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Undo
      </button>
    </div>
  );
}

/** The round + button. */
/** Out of the way while scrolling down, so it doesn't cover the amounts. */
export function AddButton({
  ui,
  label = 'Add expense',
  onClick,
}: {
  ui: Pick<Look, 'btnPrimary'>;
  label?: string;
  onClick: () => void;
}) {
  const wide = useWide();
  const isHidden = useScrollingDown() && !wide;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`pinned fixed bottom-5 right-5 sm:right-[max(1.25rem,calc(50vw-14.75rem))] pc:right-5 z-30 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center active:scale-95 transition duration-200 ${
        isHidden ? 'pointer-events-none translate-y-24 opacity-0' : ''
      } ${ui.btnPrimary}`}
    >
      <Plus className="w-7 h-7" />
    </button>
  );
}

/** Holds the add box: over the list on a phone, always open beside it on a PC. */
export function AddFrame({
  name,
  panel,
  open = true,
  onClose,
  children,
}: {
  /** What is being added to. */
  name: string;
  panel: boolean;
  /** Closed keeps what was typed. */
  open?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-sm font-bold text-ui-900">Quick Add ({name})</h2>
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
      {children}
    </>
  );
  if (panel) return <AddPanel>{content}</AddPanel>;
  return (
    <div
      className={`above-keyboard fixed inset-0 z-50 bg-slate-900/60 items-end sm:items-center justify-center ${
        open ? 'flex' : 'hidden'
      }`}
      onClick={onClose}
    >
      <div
        className="max-h-full overflow-y-auto bg-ui-0 w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-4 pb-6 sm:pb-4 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-ui-300 rounded-full mx-auto sm:hidden" />
        {content}
      </div>
    </div>
  );
}

/** Changes one thing that was bought. */
export function EditForm({
  name,
  items,
  onItems,
  amount,
  onAmount,
  amountLabel = 'Amount',
  date,
  onDate,
  dateRequired = false,
  fields,
  extra,
  order,
  ui,
  busy = false,
  error = null,
  onSave,
  onAgain,
  onDelete,
  onClose,
}: {
  /** What it was called before. */
  name: string;
  /** Left out for money put in, which has only an amount. */
  items?: string;
  onItems?: (value: string) => void;
  amount: string;
  onAmount: (value: string) => void;
  amountLabel?: string;
  date: string;
  onDate: (value: string) => void;
  dateRequired?: boolean;
  /** More fields, two in a row. */
  fields?: React.ReactNode;
  /** Anything that needs the full width. */
  extra?: React.ReactNode;
  /** Buttons that change its place. */
  order?: React.ReactNode;
  ui: Look;
  busy?: boolean;
  error?: string | null;
  onSave: () => void;
  /** Left out where nothing can be added. */
  onAgain?: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  // Opened low on the screen, its buttons would be out of sight.
  useEffect(() => {
    const form = formRef.current;
    if (form && form.getBoundingClientRect().bottom > window.innerHeight - 16) {
      form.scrollIntoView({ block: 'center' });
    }
  }, []);
  const save = () => {
    if (!busy) onSave();
  };
  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      aria-label={`Change ${name}`}
      className="min-w-0 flex-1 space-y-2.5"
    >
      <div className="grid grid-cols-2 gap-2.5">
        {onItems && (
          <label className={`col-span-2 ${labelClass}`}>
            Item
            <ItemBox
              aria-label="Item"
              value={items ?? ''}
              onChange={onItems}
              onEnter={save}
              className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
            />
          </label>
        )}
        <label className={labelClass}>
          {amountLabel}
          <AmountInput
            negative
            value={amount}
            onValue={onAmount}
            className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
          />
        </label>
        <label className={labelClass}>
          Day
          <input
            type="date"
            required={dateRequired}
            value={date}
            onChange={(e) => onDate(e.target.value)}
            className={`mt-1 ${dateClass} ${ui.focusBorder}`}
          />
        </label>
        {fields}
      </div>
      {extra}
      <Problem text={error} />
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`flex-1 ${mainButton} ${ui.btnPrimary}`}>
          Save
        </button>
        <button type="button" onClick={onClose} className={plainButton}>
          Cancel
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-4">
          {onAgain && (
            <button
              type="button"
              onClick={onAgain}
              className={`flex items-center gap-1 py-1 text-xs font-semibold ${ui.activeText}`}
            >
              <Repeat className="w-3.5 h-3.5" />
              Add Again Today
            </button>
          )}
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center gap-1 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
        {order && <div className="flex gap-1.5">{order}</div>}
      </div>
    </form>
  );
}
