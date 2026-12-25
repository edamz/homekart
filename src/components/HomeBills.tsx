'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Pencil, Plus } from 'lucide-react';
import { fieldClass } from '@/components/SignIn';
import { getMaldivesDateKey } from '@/lib/supabase';
import type { Bill, BillsAccess } from '@/lib/people-types';

const REFRESH_MS = 30000;
const round = (value: number) => Math.round(value * 100) / 100;
const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const mainButton =
  'flex-1 py-2 px-3 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold';

function shortDay(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** The due date in a month. A bill due on the 31st falls on the last day of a short one. */
function dueDate(month: string, day: number): string {
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

interface HomeBillsProps {
  monthKey: string;
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** After a change, so the home total is right too. */
  onChanged: () => void;
}

interface BillsData {
  month: string;
  access: BillsAccess;
  bills: Bill[];
  unpaid_before: string[];
}

/** Bills paid from the home budget. */
export default function HomeBills({
  monthKey,
  refreshCount,
  apiFetch,
  onChanged,
}: HomeBillsProps) {
  const [data, setData] = useState<BillsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The bill being paid, changed or added. */
  const [open, setOpen] = useState<{ id: string; mode: 'pay' | 'edit' } | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [once, setOnce] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  /** Goes up with each change, so an older answer can't bring back old figures. */
  const changesRef = useRef(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const changes = changesRef.current;
      try {
        const res = await apiFetch(`/api/bills?month=${encodeURIComponent(monthKey)}`, {
          cache: 'no-store',
          signal,
        });
        const json = await res.json();
        if (signal.aborted || changes !== changesRef.current) return;
        if (!res.ok) throw new Error(json.error);
        setData(json);
        setError(null);
      } catch {
        if (!signal.aborted) setError('Could not load bills. Check your connection.');
      }
    },
    [apiFetch, monthKey]
  );

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.visibilityState === 'visible') load(controller.signal);
    };
    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, refreshCount]);

  const show = (next: { id: string; mode: 'pay' | 'edit' } | null, bill?: Bill) => {
    setOpen(next);
    setName(bill?.name ?? '');
    setAmount(bill ? String(bill.amount) : '');
    setDueDay(bill ? String(bill.due_day) : '');
    setOnce(bill?.once ?? false);
    setConfirmRemove(false);
    setSaveError(null);
  };

  const change = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setSaveError(null);
    changesRef.current += 1;
    let problem: string | null = null;
    try {
      const res = await apiFetch('/api/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, month: monthKey }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) problem = json?.error || 'Could not save. Try again.';
    } catch {
      problem = 'Could not save. Check your connection.';
    }
    changesRef.current += 1;
    await load(new AbortController().signal);
    setBusy(false);
    if (problem) setSaveError(problem);
    else {
      show(null);
      onChanged();
    }
  };

  // Never show one month's bills under another's name.
  const current = data?.month === monthKey ? data : null;
  const bills = current?.bills ?? [];
  const canPay = current?.access === 'pay' || current?.access === 'manage';
  const canManage = current?.access === 'manage';
  const paid = round(bills.reduce((sum, bill) => sum + (bill.paid?.amount ?? 0), 0));
  const expected = round(bills.reduce((sum, bill) => sum + (bill.paid?.amount ?? bill.amount), 0));
  const today = getMaldivesDateKey();

  const errorText = saveError && (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {saveError}
    </p>
  );

  const editForm = (id?: string) => (
    <form
      className="py-2 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        change({
          action: 'save',
          ...(id ? { id } : {}),
          name,
          amount,
          due_day: dueDay,
          once,
        });
      }}
    >
      <input
        type="text"
        aria-label="Bill name"
        placeholder="e.g. Electricity"
        maxLength={40}
        autoComplete="off"
        autoFocus={!id}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className={fieldClass}
      />
      <div className="flex gap-2">
        <label className="flex-1 min-w-0 text-xs font-semibold text-ui-600">
          Amount
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
        <label className="flex-1 min-w-0 text-xs font-semibold text-ui-600">
          Due day (1–31)
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="31"
            value={dueDay}
            onChange={(e) => setDueDay(e.target.value)}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs text-ui-700">
        <input type="checkbox" checked={!once} onChange={(e) => setOnce(!e.target.checked)} />
        Repeats every month
      </label>
      {confirmRemove && (
        <p className="text-xs text-ui-700">
          Remove this bill from this month on? Earlier months keep it.
        </p>
      )}
      {errorText}
      <div className="flex gap-2">
        {confirmRemove ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => change({ action: 'remove', id })}
              className="flex-1 py-2 rounded-xl bg-rose-600 disabled:opacity-50 text-white text-xs font-semibold"
            >
              Remove
            </button>
            <button type="button" onClick={() => setConfirmRemove(false)} className={smallButton}>
              Keep
            </button>
          </>
        ) : (
          <>
            <button
              type="submit"
              disabled={busy || !name.trim() || !amount || !dueDay}
              className={mainButton}
            >
              Save bill
            </button>
            {id && (
              <button type="button" onClick={() => setConfirmRemove(true)} className={smallButton}>
                Remove
              </button>
            )}
            <button type="button" onClick={() => show(null)} className={smallButton}>
              Cancel
            </button>
          </>
        )}
      </div>
    </form>
  );

  const payForm = (bill: Bill) => (
    <form
      className="pb-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        change(bill.paid ? { action: 'unpay', id: bill.id } : { action: 'pay', id: bill.id, amount });
      }}
    >
      {!bill.paid && (
        <label className="block text-xs font-semibold text-ui-600">
          Amount paid
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
      )}
      {errorText}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || (!bill.paid && !amount)}
          className={bill.paid ? smallButton : mainButton}
        >
          {bill.paid ? 'Mark as not paid' : 'Mark as paid'}
        </button>
        <button type="button" onClick={() => show(null)} className={smallButton}>
          Cancel
        </button>
      </div>
    </form>
  );

  return (
    <section
      aria-label="Bills"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">Bills paid</h2>
        {bills.length > 0 && (
          <span className="text-sm text-ui-500 tabular-nums">
            <strong className="text-lg font-extrabold text-ui-900">{paid.toLocaleString()}</strong>{' '}
            of {expected.toLocaleString()}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
      {!current && !error && <p className="py-2 text-xs text-ui-500">Loading...</p>}
      {current && current.unpaid_before.length > 0 && (
        <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          Not marked paid last month: {current.unpaid_before.join(', ')}
        </p>
      )}
      {current && bills.length === 0 && (
        <p className="py-2 text-xs text-ui-500">No bills this month.</p>
      )}

      <ul className="mt-1 divide-y divide-ui-100">
        {bills.map((bill) => {
          const due = dueDate(monthKey, bill.due_day);
          const late = !bill.paid && due < today;
          const status = bill.paid
            ? `Paid by ${bill.paid.by}, ${shortDay(bill.paid.on)}`
            : late
              ? `Overdue since ${shortDay(due)}`
              : due === today
                ? 'Due today'
                : `Due ${shortDay(due)}`;
          return (
            <li key={bill.id}>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`${bill.name}, ${status}`}
                  disabled={!canPay || busy}
                  onClick={() =>
                    open?.id === bill.id && open.mode === 'pay'
                      ? show(null)
                      : show({ id: bill.id, mode: 'pay' }, bill)
                  }
                  className="flex-1 min-w-0 flex items-center gap-2.5 py-2.5 text-left"
                >
                  <span
                    className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      bill.paid ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-ui-300'
                    }`}
                  >
                    {bill.paid && <Check className="w-3 h-3" strokeWidth={3} />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate text-sm text-ui-800">{bill.name}</span>
                    <span
                      className={`block text-[11px] ${
                        late
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : bill.paid
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-ui-500'
                      }`}
                    >
                      {status}
                      {bill.once && ' · one time'}
                    </span>
                  </span>
                  <span className="text-sm font-bold text-ui-900 tabular-nums">
                    {(bill.paid?.amount ?? bill.amount).toLocaleString()}
                  </span>
                </button>
                {canManage && (
                  <button
                    type="button"
                    aria-label={`Change ${bill.name}`}
                    disabled={busy}
                    onClick={() =>
                      open?.id === bill.id && open.mode === 'edit'
                        ? show(null)
                        : show({ id: bill.id, mode: 'edit' }, bill)
                    }
                    className="shrink-0 -mr-2 p-2.5 text-ui-400 hover:text-ui-600"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>
              {open?.id === bill.id && (open.mode === 'pay' ? payForm(bill) : editForm(bill.id))}
            </li>
          );
        })}
      </ul>

      {open?.id !== 'new' && !bills.some((bill) => bill.id === open?.id) && errorText}

      {canManage &&
        (open?.id === 'new' ? (
          editForm()
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => show({ id: 'new', mode: 'edit' })}
            className="mt-1 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add a bill
          </button>
        ))}
    </section>
  );
}
