'use client';

import { figure } from '@/lib/money';
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, Settings, X } from 'lucide-react';
import { postPeople } from '@/components/PeopleModal';
import { fieldClass } from '@/components/SignIn';
import TripForm from '@/components/TripForm';
import { mainLook, type Look } from '@/lib/budget-look';
import { titleOf } from '@/lib/budget-name';
import { DOTS, THEMES } from '@/lib/themes';
import type { EnvKey, Me, OpenList } from '@/lib/people-types';
import { formatTripDate, formatTripDates } from '@/lib/trip-types';
import type { Trips } from '@/lib/use-trips';

/** A budget someone else shared says whose it is. */
export function listLabel(list: OpenList): string {
  return list.budget_of && !list.own ? `${list.name} (${list.budget_of})` : titleOf(list);
}

interface ListPickerProps {
  /** Where the button that opens this ends, so it opens right under it. */
  top: number;
  me: Me;
  lists: OpenList[];
  trips: Trips;
  /** How each budget looks, by id. */
  looks: Record<string, Look>;
  envKey: EnvKey;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** The short-term budget that is open, or null. */
  openShort: string | null;
  /** Go straight to making one. */
  startNew: boolean;
  /** Today's date in the Maldives. */
  today: string;
  onOpen: (id: EnvKey) => void;
  onOpenShort: (id: string) => void;
  /** Opens a list or short-term budget at its settings. */
  onOpenSettings: (id: string) => void;
  /** Reloads the lists, then opens the one named, if any. */
  onChanged: (openId?: EnvKey) => Promise<void>;
  onClose: () => void;
}

/** What the form for a new budget needs to match the rest of this window. */
const FORM_LOOK = {
  btnPrimary: 'bg-accent text-accent-ink',
  btnIcon: '',
  focusBorder: 'focus:border-accent-edge',
  activeText: '',
  chip: '',
};
const BUDGET_TYPES = [
  ['monthly', 'Monthly'],
  ['short', 'Short Term'],
] as const;

const headingClass = 'px-1 pb-1 text-xs font-bold text-ui-600';
const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';

/** Choosing a budget, and making separate budgets. */
export default function ListPicker({
  top,
  me,
  lists,
  trips,
  looks,
  envKey,
  apiFetch,
  openShort,
  startNew,
  today,
  onOpen,
  onOpenShort,
  onOpenSettings,
  onChanged,
  onClose,
}: ListPickerProps) {
  const [form, setForm] = useState<'new' | null>(startNew ? 'new' : null);
  const [type, setType] = useState<'monthly' | 'short'>('monthly');
  const [showEnded, setShowEnded] = useState(false);
  const allTrips = trips.data?.trips ?? [];
  const ended = allTrips.filter((trip) => trip.end);
  const shownTrips = [...allTrips.filter((trip) => !trip.end), ...(showEnded ? ended : [])];
  const loadTrips = trips.load;
  useEffect(() => {
    loadTrips();
  }, [loadTrips]);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [removed, setRemoved] = useState<Array<{ id: string; name: string }>>([]);
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadMore = useCallback(async () => {
    try {
      const res = await apiFetch('/api/people', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setRemoved(data.removed_budgets ?? []);
      setAmounts(data.budget_amounts ?? {});
    } catch {
      // Only the "Bring Back" buttons and the monthly amounts need this.
    }
  }, [apiFetch]);

  useEffect(() => {
    loadMore();
  }, [loadMore]);

  const openForm = (next: 'new' | null) => {
    setForm(next);
    setName('');
    setAmount('');
    setError(null);
  };

  const change = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await postPeople(apiFetch, body);
    if (result.error) setError(result.error);
    else {
      openForm(null);
      await onChanged(result.id);
      if (!result.id) await loadMore();
    }
    setBusy(false);
  };

  const errorText = error && (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {error}
    </p>
  );

  /** With its name spelled out for the one that is open. */
  const settingsButton = (id: string, name: string, isOpen: boolean) => (
    <button
      type="button"
      aria-label={isOpen ? undefined : `Settings for ${name}`}
      onClick={() => onOpenSettings(id)}
      className={
        isOpen
          ? 'mr-2 flex shrink-0 items-center gap-1 rounded-full border border-accent-edge px-3 py-1.5 text-xs font-semibold text-accent-text'
          : 'mr-1 flex h-11 w-11 shrink-0 items-center justify-center text-ui-500 hover:text-ui-700'
      }
    >
      <Settings className={isOpen ? 'h-3.5 w-3.5' : 'h-[18px] w-[18px]'} />
      {isOpen && 'Settings'}
    </button>
  );

  const separate = lists.filter((list) => list.budget_of);
  const others = lists.filter((list) => !list.own && !list.budget_of);
  const about = (list: OpenList) => {
    if (list.budget_of) {
      const amount = amounts[list.id];
      return amount > 0 ? `${figure(amount)} a month` : 'Monthly budget';
    }
    if (!list.own) return 'Shared with you';
    return me.role === 'separate' ? 'My own spending' : 'Our shared budget';
  };
  const rows = (group: OpenList[]) => (
    <ul className="rounded-xl border border-ui-200 divide-y divide-ui-100">
      {group.map((list) => {
        const isOpen = !openShort && list.id === envKey;
        const label = listLabel(list);
        return (
          <li key={list.id} className="flex items-center">
            <button
              type="button"
              aria-label={label}
              aria-current={isOpen}
              onClick={() => onOpen(list.id)}
              className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left"
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  list.id === me.id
                    ? THEMES[mainLook(me)].bar
                    : looks[list.id]
                      ? THEMES[looks[list.id]].bar
                      : DOTS[list.color]
                }`}
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ui-900">{label}</span>
                <span className="block truncate text-[11px] text-ui-500">{about(list)}</span>
              </span>
              {isOpen && <Check className="h-4 w-4 shrink-0 text-ui-500" />}
            </button>
            {settingsButton(list.id, label, isOpen)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center px-3 pb-3 pc:justify-start"
      style={{ paddingTop: top + 8 }}
      onClick={(e) => {
        // Not while typing a new budget, which a stray tap would lose.
        if (e.target === e.currentTarget && !form) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Budgets"
        className="bg-ui-0 w-full max-w-md max-h-full rounded-2xl p-4 shadow-2xl space-y-3 overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ui-900">
            {startNew ? 'New Budget' : 'Open a Budget'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close budgets"
            className="p-1 text-ui-400 hover:text-ui-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nothing else to open yet. */}
        {!startNew && rows(lists.filter((list) => list.own && !list.budget_of))}
        {separate.length > 0 && (
          <section aria-label="Separate Budgets">
            <h3 className={headingClass}>Separate</h3>
            {rows(separate)}
          </section>
        )}

        {allTrips.length > 0 && (
          <section aria-label="Short-Term Budgets">
            <h3 className={headingClass}>Short Term</h3>
            <ul className="rounded-xl border border-ui-200 divide-y divide-ui-100 empty:hidden">
              {shownTrips.map((trip) => (
                <li key={trip.id}>
                  <div className="flex items-center">
                  <button
                    type="button"
                    aria-current={trip.id === openShort}
                    onClick={() => onOpenShort(trip.id)}
                    className="min-w-0 flex-1 flex items-center justify-between gap-2.5 px-3 py-3 text-left"
                  >
                    <span
                      className={`shrink-0 w-2.5 h-2.5 rounded-full ${THEMES[looks[trip.id]].bar}`}
                    />
                    <span className="flex-1 truncate text-sm font-semibold text-ui-900">
                      {trip.name}
                    </span>
                    {trip.id !== openShort && (
                      <span className="shrink-0 text-[11px] text-ui-500">
                        {trip.end
                          ? formatTripDates(trip.start, trip.end)
                          : `Since ${formatTripDate(trip.start)}`}
                      </span>
                    )}
                    {trip.id === openShort && (
                      <Check className="shrink-0 w-4 h-4 text-ui-500" />
                    )}
                  </button>
                  {settingsButton(trip.id, trip.name, trip.id === openShort)}
                  </div>
                </li>
              ))}
            </ul>
            {ended.length > 0 && (
              <button
                type="button"
                aria-expanded={showEnded}
                onClick={() => setShowEnded(!showEnded)}
                className="px-1 py-2 text-xs font-semibold text-ui-600 underline underline-offset-2"
              >
                {showEnded ? 'Hide Ended' : `Show Ended (${ended.length})`}
              </button>
            )}
          </section>
        )}

        {others.length > 0 && (
          <section aria-label="Other People">
            <h3 className={headingClass}>Other People</h3>
            {rows(others)}
          </section>
        )}

        {removed.map((budget) => (
            <div key={budget.id} className="flex items-center justify-between gap-2 px-3">
              <span className="truncate text-xs text-ui-500">{budget.name} (removed)</span>
              <button
                type="button"
                disabled={busy}
                aria-label={`Bring Back ${budget.name}`}
                onClick={() => change({ action: 'update_budget', id: budget.id, removed: false })}
                className="shrink-0 text-xs font-semibold text-accent-text underline underline-offset-2"
              >
                Bring Back
              </button>
            </div>
        ))}

        {me.can_create_budgets &&
          (form === 'new' ? (
            <div className="space-y-3 rounded-xl border border-ui-200 p-3">
              <div
                role="group"
                aria-label="Type of Budget"
                className="grid grid-cols-2 gap-1 rounded-xl bg-ui-100 p-1"
              >
                {BUDGET_TYPES.map(([option, label]) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={type === option}
                    onClick={() => setType(option)}
                    className={`py-1.5 rounded-lg text-xs font-semibold ${
                      type === option ? 'bg-accent text-accent-ink' : 'text-ui-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {type === 'short' ? (
                <>
                  <p className="text-xs text-ui-500">
                    For a trip or an event. Not part of any monthly budget. It runs across months
                    until you end it.
                  </p>
                  {trips.data ? (
                    <TripForm
                      people={trips.data.people}
                      myId={me.id}
                      today={today}
                      ui={FORM_LOOK}
                      onSend={trips.send}
                      onDone={(id) => id && onOpenShort(id)}
                      onCancel={null}
                    />
                  ) : (
                    <p className="text-xs text-ui-500">{trips.error ?? 'Loading...'}</p>
                  )}
                </>
              ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                change({ action: 'create_budget', name, amount });
              }}
            >
              <p className="text-xs text-ui-500">
                Has its own spending, To Buy and monthly amount. Private until you share it in
                Settings.
              </p>
              <label className="block text-xs font-semibold text-ui-600">
                Name
                <input
                  type="text"
                  autoFocus
                  autoComplete="off"
                  maxLength={20}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Holiday"
                  className={`mt-1 ${fieldClass}`}
                />
              </label>
              <label className="block text-xs font-semibold text-ui-600">
                Monthly Amount (Optional)
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 1500"
                  className={`mt-1 ${fieldClass}`}
                />
              </label>
              {errorText}
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="w-full py-2.5 rounded-xl bg-accent disabled:opacity-50 text-accent-ink text-sm font-semibold"
              >
                {busy ? 'Creating...' : 'Create Budget'}
              </button>
            </form>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openForm('new')}
              className="w-full py-2.5 px-3 rounded-xl border border-ui-300 text-sm font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              New Budget
              <span className="rounded bg-ui-200 px-1.5 py-0.5 text-[10px] font-bold text-ui-600">
                BETA
              </span>
            </button>
          ))}
        {!form && errorText}
        <p className="text-center text-xs text-ui-500">
          Signed in as <strong className="font-semibold text-ui-700">{me.name}</strong>
        </p>
      </div>
    </div>
  );
}
