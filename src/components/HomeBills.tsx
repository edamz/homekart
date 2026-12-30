'use client';

import { figure, figureOf, round } from '@/lib/money';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, CircleAlert, CircleCheck, Plus, TrendingUp } from 'lucide-react';
import { ICONS, IconBox } from '@/components/CategoryIcon';
import IconGrid from '@/components/IconGrid';
import { fieldClass } from '@/components/SignIn';
import {
  billCost,
  dueDate,
  isOverdue,
  isToPay,
  percentAboveUsual,
  usualCost,
} from '@/lib/bill-dates';
import { billIcon } from '@/lib/bill-icons';
import { CATEGORY_COLORS, type CategoryIconId } from '@/lib/categories';
import { getMaldivesDateKey } from '@/lib/supabase';
import { useWide } from '@/lib/use-wide';
import type { Bill, BillsAccess, PaidMonth } from '@/lib/people-types';

const REFRESH_MS = 30000;
/** The tab for a bill being added. */
const NEW = 'new';
/** Earlier payments shown before tapping Show all. */
const PAST_SHOWN = 3;
const iconClass = 'shrink-0 w-4 h-4';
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

/** With the year when it isn't the year being shown. */
function shortMonth(monthKey: string, shownMonth: string): string {
  return new Date(`${monthKey}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    ...(monthKey.slice(0, 4) === shownMonth.slice(0, 4) ? {} : { year: '2-digit' }),
    timeZone: 'UTC',
  });
}

const COMMON_NAMES = [
  'Rent',
  'Electricity',
  'Water',
  'Internet',
  'Phone',
  'Gas',
  'TV',
  'Insurance',
];

interface HomeBillsProps {
  /** A separate budget. Left out for the home budget. */
  budgetId?: string;
  monthKey: string;
  refreshCount: number;
  /** What is collected less what is given out. Null for those who can't open Home. */
  leftForBills: number | null;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Only practice mode sets this. */
  today?: string;
  /** After a change, so the home total is right too. */
  onChanged: () => void;
}

interface BillsData {
  month: string;
  access: BillsAccess;
  bills: Bill[];
  unpaid_before: string[];
  /** Earlier payments, by bill id. */
  past: Record<string, PaidMonth[]>;
}

/** Bills paid from a budget: one tab each, or on a PC, all in one list. */
export default function HomeBills({
  budgetId,
  monthKey,
  refreshCount,
  leftForBills,
  apiFetch,
  onChanged,
  today = getMaldivesDateKey(),
}: HomeBillsProps) {
  const wide = useWide();
  const [data, setData] = useState<BillsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The open tab. Until one is tapped, the first bill still to pay. */
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [occasional, setOccasional] = useState(false);
  /** The icon chosen in the form, or null while the name decides. */
  const [icon, setIcon] = useState<CategoryIconId | null>(null);
  const [showIcons, setShowIcons] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showAllPast, setShowAllPast] = useState(false);
  /** Goes up with each change, so an older answer can't bring back old figures. */
  const changesRef = useRef(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const changes = changesRef.current;
      try {
        const of = budgetId ? `&list=${encodeURIComponent(budgetId)}` : '';
        const res = await apiFetch(`/api/bills?month=${encodeURIComponent(monthKey)}${of}`, {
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
    [apiFetch, monthKey, budgetId]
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

  const pick = (id: string | null, edit = false, bill?: Bill) => {
    setPicked(id);
    setEditing(edit);
    setName(bill?.name ?? '');
    setAmount(String(bill?.amount ?? ''));
    setDueDay(String(bill?.due_day ?? ''));
    setOccasional(bill?.occasional ?? false);
    setIcon(bill?.icon ?? null);
    setShowIcons(false);
    setConfirmRemove(false);
    setShowAllPast(false);
    setSaveError(null);
  };

  const change = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setSaveError(null);
    changesRef.current += 1;
    let problem: string | null = null;
    // Stay on the bill just paid or changed, or open the one just added.
    let next = typeof body.id === 'string' && body.action !== 'remove' ? body.id : null;
    try {
      const res = await apiFetch('/api/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, month: monthKey, list: budgetId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) problem = json?.error || 'Could not save. Try again.';
      else if (json?.id) next = json.id;
    } catch {
      problem = 'Could not save. Check your connection.';
    }
    changesRef.current += 1;
    await load(new AbortController().signal);
    setBusy(false);
    if (problem) setSaveError(problem);
    else {
      pick(next);
      onChanged();
    }
  };

  // Never show one month's bills under another's name.
  const current = data?.month === monthKey ? data : null;
  const bills = current?.bills ?? [];
  const canPay = current?.access === 'pay' || current?.access === 'manage';
  const canManage = current?.access === 'manage';
  const isLate = (bill: Bill) => isOverdue(monthKey, bill, today);
  const paidCount = bills.filter((bill) => bill.paid).length;
  const total = round(bills.reduce((sum, other) => sum + billCost(other), 0));
  const uncounted = bills.filter((other) => isToPay(other) && other.amount === null);
  // One that comes every few months isn't waiting to be paid.
  const dueCount = bills.filter((other) => other.paid || isToPay(other)).length;
  const firstMisc = bills.find((other) => other.occasional)?.id;
  const lateCount = bills.filter(isLate).length;
  const adding = canManage && editing && picked === NEW;
  const bill = adding
    ? undefined
    : (bills.find((other) => other.id === picked) ?? bills.find(isToPay) ?? bills[0]);
  const changing = canManage && editing && bill !== undefined && bill.id === picked;

  const errorText = saveError && (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {saveError}
    </p>
  );

  const tabClass = (on: boolean) =>
    `w-full flex items-center gap-1.5 pl-2 pr-2 py-3 border-l-[3px] text-left text-xs font-semibold ${
      on
        ? 'border-emerald-600 bg-ui-0 text-ui-900'
        : 'border-transparent text-ui-600 hover:text-ui-900'
    }`;

  /** What would be left if the form were saved. */
  const leftAfterSaving = (id?: string): number | null => {
    if (leftForBills === null || occasional || !(Number(amount) > 0)) return null;
    const old = bills.find((other) => other.id === id);
    if (old?.paid) return null;
    return round(leftForBills - total + (old ? billCost(old) : 0) - Number(amount));
  };

  const editForm = (id?: string) => {
    const left = leftAfterSaving(id);
    const names = COMMON_NAMES.filter(
      (common) => !bills.some((other) => other.name.toLowerCase() === common.toLowerCase())
    ).slice(0, 5);
    const formIcon = billIcon({ name, icon: icon ?? undefined });
    const formIconClass = `${CATEGORY_COLORS[formIcon.color].soft} ${CATEGORY_COLORS[formIcon.color].text}`;
    const FormIcon = ICONS[formIcon.icon];
    return (
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          change({
            action: 'save',
            ...(id ? { id } : {}),
            name,
            amount,
            due_day: dueDay,
            occasional,
            icon,
          });
        }}
      >
        <div className="flex items-end gap-2">
          <button
            type="button"
            aria-label="Change Icon"
            aria-expanded={showIcons}
            onClick={() => setShowIcons(!showIcons)}
            className={`flex h-[2.875rem] w-11 shrink-0 items-center justify-center rounded-xl ${formIconClass}`}
          >
            <FormIcon className="h-5 w-5" />
          </button>
          <label className="block min-w-0 flex-1 text-xs font-semibold text-ui-600">
            Bill Name
            <input
              type="text"
              placeholder="e.g. Electricity"
              maxLength={40}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`mt-1 ${fieldClass}`}
            />
          </label>
        </div>
        {showIcons && (
          <IconGrid
            value={formIcon.icon}
            onClass={formIconClass}
            columns="grid-cols-5 pc:grid-cols-9"
            onPick={(next) => {
              setIcon(next);
              setShowIcons(false);
            }}
          />
        )}
        {!id && names.length > 0 && (
          <div role="group" aria-label="Common bills" className="flex flex-wrap gap-1.5">
            {names.map((common) => (
              <button
                key={common}
                type="button"
                aria-pressed={name === common}
                onClick={() => setName(common)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold text-ui-700 ${
                  name === common
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-400/10'
                    : 'border-ui-300'
                }`}
              >
                {common}
              </button>
            ))}
          </div>
        )}
        <div
          role="group"
          aria-label="How often"
          className="grid grid-cols-2 gap-1 rounded-xl bg-ui-100 p-1"
        >
          {[false, true].map((every) => (
            <button
              key={String(every)}
              type="button"
              aria-pressed={occasional === every}
              onClick={() => setOccasional(every)}
              className={`rounded-lg px-1 py-1.5 text-[11px] font-semibold ${
                occasional === every ? 'bg-emerald-600 text-white' : 'text-ui-600'
              }`}
            >
              {every ? 'Every Few Months' : 'Every Month'}
            </button>
          ))}
        </div>
        <label className="block text-xs font-semibold text-ui-600">
          Amount <span className="font-normal">(Optional)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="Varies"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
        {!occasional && (
          <label className="block text-xs font-semibold text-ui-600">
            Due Day <span className="font-normal">(Optional)</span>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              placeholder="1 to 31"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className={`mt-1 ${fieldClass}`}
            />
          </label>
        )}
        <p className="text-[11px] text-ui-500">
          {confirmRemove
            ? 'Remove this bill from this month on? Earlier months keep it.'
            : occasional
              ? 'Stays in the list for when it comes. It is never overdue, and only counts in a month you pay it.'
              : 'Repeats every month until you remove it. Leave the amount and due day empty if they change.'}
        </p>
        {left !== null && !confirmRemove && (
          <p
            className={`text-xs font-bold tabular-nums ${
              left < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ui-800'
            }`}
          >
            {left < 0
              ? `You will be short by ${figure(Math.abs(left))}.`
              : `After bills will be ${figure(left)}.`}
          </p>
        )}
        {errorText}
        <div className="flex flex-wrap gap-2">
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
              <button type="submit" disabled={busy || !name.trim()} className={mainButton}>
                Save Bill
              </button>
              {id && (
                <button
                  type="button"
                  onClick={() => setConfirmRemove(true)}
                  className={smallButton}
                >
                  Remove
                </button>
              )}
              <button type="button" onClick={() => pick(id ?? null)} className={smallButton}>
                Cancel
              </button>
            </>
          )}
        </div>
      </form>
    );
  };

  const pastOf = (shown: Bill) => current?.past[shown.id] ?? [];
  const dueText = (shown: Bill) => {
    const due = dueDate(monthKey, shown);
    return due === null
      ? shown.occasional
        ? 'Pay When It Comes'
        : 'No Due Date'
      : isLate(shown)
        ? `Overdue Since ${shortDay(due)}`
        : due === today
          ? 'Due Today'
          : `Due ${shortDay(due)}`;
  };
  const paidLine = (shown: Bill) =>
    shown.paid && (
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-ui-600">
        <span>
          Paid by {shown.paid.by}, {shortDay(shown.paid.on)}
        </span>
        {canPay && (
          <button
            type="button"
            disabled={busy}
            onClick={() => change({ action: 'unpay', id: shown.id })}
            className="shrink-0 py-1 font-semibold underline underline-offset-2 disabled:opacity-50"
          >
            Mark as Not Paid
          </button>
        )}
      </div>
    );
  const editButton = (shown: Bill) =>
    canManage && (
      <button
        type="button"
        aria-label={`Edit ${shown.name}`}
        disabled={busy}
        onClick={() => pick(shown.id, true, shown)}
        className="shrink-0 -m-1.5 p-2.5 text-xs font-semibold text-ui-600 underline underline-offset-2"
      >
        Edit
      </button>
    );
  /** Asks what was paid. */
  const payForm = (shown: Bill, inLine = false) =>
    canPay && (
      <PayForm
        key={`${shown.id}-${shown.amount}`}
        bill={shown}
        past={pastOf(shown)}
        busy={busy}
        inLine={inLine}
        onPay={(paid) => change({ action: 'pay', id: shown.id, amount: paid })}
      />
    );
  const paidBefore = (shown: Bill) => {
    const past = pastOf(shown);
    if (past.length === 0) return null;
    const newest = [...past].reverse();
    const highest = Math.max(...past.map((month) => month.amount));
    const usual = usualCost(past);
    return (
      <div className="pt-2.5 border-t border-ui-100">
        <div className="flex items-baseline justify-between gap-2 text-[11px] text-ui-500">
          <h4 className="font-semibold">Paid Before</h4>
          {usual !== null && <span>Usually {figure(usual)}</span>}
        </div>
        <dl className="mt-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1">
          {(showAllPast ? newest : newest.slice(0, PAST_SHOWN)).map((month) => (
            <div key={month.month} className="contents">
              <dt className="text-[11px] text-ui-500">{shortMonth(month.month, monthKey)}</dt>
              <dd className="contents">
                <span className="h-2" aria-hidden>
                  <span
                    className="block h-full rounded-r bg-emerald-500"
                    style={{ width: `${(month.amount / highest) * 100}%` }}
                  />
                </span>
                <span className="text-right text-xs font-bold text-ui-800 tabular-nums">
                  {figure(month.amount)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
        {past.length > PAST_SHOWN && (
          <button
            type="button"
            aria-expanded={showAllPast}
            onClick={() => setShowAllPast(!showAllPast)}
            className="mt-1 py-1 text-xs font-semibold text-ui-600 underline underline-offset-2"
          >
            {showAllPast ? 'Show Less' : `Show All ${past.length}`}
          </button>
        )}
      </div>
    );
  };

  const details = (shown: Bill) => {
    const cost = shown.paid?.amount ?? shown.amount;
    const late = isLate(shown);
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="text-xs font-semibold text-ui-500 break-words">{shown.name}</h3>
            {cost === null ? (
              <p className="py-1 text-lg font-bold text-ui-500">No Amount Yet</p>
            ) : (
              <p className="text-3xl font-extrabold text-ui-900 tabular-nums">{figure(cost)}</p>
            )}
          </div>
          {editButton(shown)}
        </div>

        <p>
          <span
            className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              shown.paid
                ? 'bg-emerald-100 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-300'
                : late
                  ? 'bg-rose-100 dark:bg-rose-400/15 text-rose-700 dark:text-rose-300'
                  : 'bg-ui-100 text-ui-700'
            }`}
          >
            {shown.paid ? 'Paid' : dueText(shown)}
          </span>
        </p>
        {shown.paid && <HighNote amount={shown.paid.amount} past={pastOf(shown)} />}
        {shown.once && <p className="text-[11px] text-ui-500">This month only.</p>}
        {shown.paid ? paidLine(shown) : payForm(shown)}
        {errorText}

        {paidBefore(shown)}
      </div>
    );
  };

  /** One line of the PC's list. What is still to pay is paid right there. */
  const row = (shown: Bill) => {
    const isOpen = shown.id === picked;
    const late = isLate(shown);
    const past = pastOf(shown);
    const last = past[past.length - 1];
    const waits = isToPay(shown);
    return (
      <li
        key={shown.id}
        className={late ? '-mx-2 my-1 rounded-lg bg-amber-50 px-2 dark:bg-amber-400/10' : ''}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          aria-label={`${shown.name}, ${shown.paid ? 'paid' : late ? 'overdue' : shown.occasional ? 'every few months' : 'not paid'}`}
          disabled={busy}
          onClick={() => pick(isOpen ? null : shown.id)}
          className="flex w-full items-center justify-between gap-3 py-2 text-left"
        >
          <BillIcon bill={shown} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold text-ui-900">
              {shown.name}
            </span>
            <span
              className={`block text-xs ${
                late ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-ui-500'
              }`}
            >
              {shown.paid
                ? `Paid ${shortDay(shown.paid.on)}`
                : shown.occasional
                  ? 'Paid every few months'
                  : dueText(shown)}
            </span>
          </span>
          <span className="shrink-0 flex items-center gap-1.5 text-sm font-bold text-ui-900 tabular-nums">
            {shown.paid ? (
              <>
                {figure(shown.paid.amount)}
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={3} />
              </>
            ) : shown.occasional ? (
              last && (
                <span className="text-xs font-normal text-ui-500">
                  Last {figure(last.amount)} in {shortMonth(last.month, monthKey)}
                </span>
              )
            ) : (
              figureOf(shown.amount)
            )}
            <ChevronDown className={`w-4 h-4 text-ui-400 ${isOpen ? 'rotate-180' : ''}`} />
          </span>
        </button>
        {waits && <div className="pb-2.5">{payForm(shown, true)}</div>}
        {isOpen && (
          <div className="space-y-3 pb-3">
            {changing ? (
              editForm(shown.id)
            ) : (
              <>
                {!shown.paid && !waits && payForm(shown, true)}
                {shown.paid && <HighNote amount={shown.paid.amount} past={past} />}
                {shown.once && <p className="text-[11px] text-ui-500">This month only.</p>}
                {paidLine(shown)}
                {paidBefore(shown) ?? (
                  <p className="text-[11px] text-ui-500">No earlier payments yet.</p>
                )}
                {editButton(shown)}
              </>
            )}
          </div>
        )}
      </li>
    );
  };
  const list = current && (bills.length > 0 || canManage) && (
    <div className="px-4 pb-3 pt-1.5">
      {!editing && saveError && <div className="pb-1">{errorText}</div>}
      <ul className="divide-y divide-ui-100">{bills.map(row)}</ul>
      {adding ? (
        <div className="border-t border-ui-100 pt-3">{editForm()}</div>
      ) : (
        canManage && (
          <button
            type="button"
            disabled={busy}
            onClick={() => pick(NEW, true)}
            className="mt-1 flex items-center gap-1 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Bill
          </button>
        )
      )}
    </div>
  );

  return (
    <section aria-label="Bill Pay" className="bg-ui-0 rounded-xl border border-ui-200 shadow-sm">
      <div className="px-4 pt-4 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">Bill Pay</h2>
        {bills.length > 0 && (
          <span className="text-xs text-ui-500 tabular-nums">
            {paidCount} of {dueCount} paid
            {lateCount > 0 && (
              <strong className="font-semibold text-rose-600 dark:text-rose-400">
                {' '}
                · {lateCount} overdue
              </strong>
            )}
          </span>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="px-4 pt-1 text-xs font-semibold text-rose-600 dark:text-rose-300"
        >
          {error}
        </p>
      )}
      {current && current.unpaid_before.length > 0 && (
        <p className="px-4 pt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          Not marked paid last month: {current.unpaid_before.join(', ')}
        </p>
      )}
      {!current && !error && <p className="p-4 text-xs text-ui-500">Loading...</p>}

      {current && leftForBills !== null && !wide && <Money left={leftForBills} total={total} />}
      {uncounted.length > 0 && leftForBills !== null && !wide && (
        <p className="px-4 pt-1.5 text-[11px] text-ui-500">
          Not counted, as there is no amount yet: {uncounted.map((other) => other.name).join(', ')}
        </p>
      )}

      {current && bills.length === 0 && !canManage && (
        <p className="px-4 pt-2 pb-4 text-xs text-ui-500">No bills yet.</p>
      )}
      {wide && list}
      {!wide && current && (bills.length > 0 || canManage) && (
        <div className="mt-3 flex border-t border-ui-200">
          <div className="w-28 min-[360px]:w-32 shrink-0 bg-ui-100 rounded-bl-xl">
            <div role="tablist" aria-label="Bills" aria-orientation="vertical">
              {bills.map((other) => {
                const late = isLate(other);
                return (
                  <React.Fragment key={other.id}>
                    {other.id === firstMisc && (
                      <span
                        role="presentation"
                        className="block px-2 pt-3 pb-1 text-[11px] text-ui-500"
                      >
                        Misc Bills
                      </span>
                    )}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={other.id === bill?.id}
                      aria-label={`${other.name}, ${other.paid ? 'paid' : late ? 'overdue' : other.occasional ? 'every few months' : 'not paid'}`}
                      disabled={busy}
                      onClick={() => pick(other.id)}
                      className={tabClass(other.id === bill?.id)}
                    >
                      <BillIcon bill={other} mark={other.paid ? 'paid' : late ? 'late' : null} />
                      <span className="min-w-0 break-words">{other.name}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
            {canManage && (
              <button
                type="button"
                aria-pressed={adding}
                disabled={busy}
                onClick={() => pick(NEW, true)}
                className={`${tabClass(adding)} !text-emerald-700 dark:!text-emerald-300`}
              >
                <Plus className={iconClass} />
                Add Bill
              </button>
            )}
          </div>
          <div
            className="flex-1 min-w-0 p-3 min-[360px]:p-4"
            {...(bill ? { role: 'tabpanel', 'aria-label': bill.name } : {})}
          >
            {adding ? (
              editForm()
            ) : changing ? (
              editForm(bill.id)
            ) : bill ? (
              details(bill)
            ) : (
              <p className="text-xs text-ui-500">
                Add the bills that come every month, like rent or electricity.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** A bill's icon, and on a phone's tab, whether it is paid or late. */
function BillIcon({ bill, mark }: { bill: Bill; mark?: 'paid' | 'late' | null }) {
  const { icon, color } = billIcon(bill);
  const { soft, text } = CATEGORY_COLORS[color];
  const Mark = mark === 'paid' ? CircleCheck : CircleAlert;
  if (mark === undefined) return <IconBox Icon={ICONS[icon]} className={`${soft} ${text}`} />;
  const Icon = ICONS[icon];
  return (
    <span
      aria-hidden
      className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${soft} ${text}`}
    >
      <Icon className="h-[15px] w-[15px]" />
      {mark && (
        <Mark
          strokeWidth={2.5}
          className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-ui-0 ${
            mark === 'paid'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-600 dark:text-rose-400'
          }`}
        />
      )}
    </span>
  );
}

/** What the home budget has for bills, against what they cost. */
function Money({ left, total }: { left: number; total: number }) {
  const after = round(left - total);
  const short = after < 0;
  const figures = [
    { label: 'Left for Bills', value: left },
    { label: 'Bills This Month', value: total },
    { label: short ? 'Short By' : 'After Bills', value: Math.abs(after) },
  ];
  return (
    <dl
      className={`mx-4 mt-2 px-3 py-2 rounded-lg flex justify-between gap-2 ${
        short ? 'bg-rose-50 dark:bg-rose-400/10' : 'bg-ui-100'
      }`}
    >
      {figures.map(({ label, value }, index) => (
        <div key={label}>
          <dt className="text-[11px] text-ui-500">{label}</dt>
          <dd
            className={`text-sm font-bold tabular-nums ${
              index < 2
                ? 'text-ui-900'
                : short
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {figure(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Points out a bill that costs much more than it has lately. */
function HighNote({ amount, past }: { amount: number; past: PaidMonth[] }) {
  const percent = percentAboveUsual(amount, past);
  if (percent === null) return null;
  return (
    <p className="flex items-start gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
      <TrendingUp className="shrink-0 w-3.5 h-3.5" />
      {percent}% more than usual
    </p>
  );
}

/** Starts at the usual amount, for bills that change each month. */
function PayForm({
  bill,
  past,
  busy,
  inLine,
  onPay,
}: {
  bill: Bill;
  past: PaidMonth[];
  busy: boolean;
  /** Beside its button, as in the PC's list. */
  inLine: boolean;
  onPay: (amount: string) => void;
}) {
  const [amount, setAmount] = useState(String(bill.amount ?? ''));
  const usual = usualCost(past);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onPay(amount);
  };
  if (inLine) {
    return (
      <form onSubmit={submit} className="space-y-1.5">
        <div className="flex gap-2">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            aria-label={`Amount paid for ${bill.name}`}
            placeholder={usual === null ? 'Amount' : `Usually ${figure(usual)}`}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`!w-auto min-w-0 flex-1 ${fieldClass}`}
          />
          <button type="submit" disabled={busy || !amount} className={mainButton}>
            Mark as Paid
          </button>
        </div>
        <HighNote amount={Number(amount)} past={past} />
      </form>
    );
  }
  return (
    <form className="space-y-2" onSubmit={submit}>
      <label className="block text-xs font-semibold text-ui-600">
        Amount Paid
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="Enter amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <HighNote amount={Number(amount)} past={past} />
      <button
        type="submit"
        disabled={busy || !amount}
        className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-sm font-semibold"
      >
        Mark as Paid
      </button>
    </form>
  );
}
