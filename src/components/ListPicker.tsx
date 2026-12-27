'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, X } from 'lucide-react';
import { postPeople } from '@/components/PeopleModal';
import { fieldClass } from '@/components/SignIn';
import SharePills from '@/components/SharePills';
import TripForm from '@/components/TripForm';
import type { Look } from '@/lib/budget-look';
import { DOTS, THEMES } from '@/lib/themes';
import type { EnvKey, Me, OpenList } from '@/lib/people-types';
import { formatTripDate, formatTripDates } from '@/lib/trip-types';
import type { Trips } from '@/lib/use-trips';

/** A budget someone else shared says whose it is. */
export function listLabel(list: OpenList): string {
  return list.budget_of && !list.own ? `${list.name} (${list.budget_of})` : list.name;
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
  /** Today's date in the Maldives. */
  today: string;
  onOpen: (id: EnvKey) => void;
  onOpenShort: (id: string) => void;
  /** Reloads the lists, then opens the one named, if any. */
  onChanged: (openId?: EnvKey) => Promise<void>;
  onClose: () => void;
}

/** What the form for a new budget needs to match the rest of this window. */
const FORM_LOOK = {
  btnPrimary: 'bg-emerald-600 text-white',
  btnIcon: '',
  focusBorder: 'focus:border-emerald-600',
  activeText: '',
};
const BUDGET_TYPES = [
  ['monthly', 'Monthly'],
  ['short', 'Short Term'],
] as const;

const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';

/** Choosing a list, and making and changing separate budgets. */
export default function ListPicker({
  top,
  me,
  lists,
  trips,
  looks,
  envKey,
  apiFetch,
  openShort,
  today,
  onOpen,
  onOpenShort,
  onChanged,
  onClose,
}: ListPickerProps) {
  const [form, setForm] = useState<'new' | EnvKey | null>(null);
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
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [people, setPeople] = useState<Array<{ id: string; name: string }>>([]);
  const [sharedWith, setSharedWith] = useState<Record<string, string[]>>({});
  const [removed, setRemoved] = useState<Array<{ id: string; name: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadRemoved = useCallback(async () => {
    try {
      const res = await apiFetch('/api/people', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setRemoved(json.removed_budgets ?? []);
      setSharedWith(json.shared_with ?? {});
      setPeople(
        json.people.filter(
          (person: { id: string; active?: boolean }) =>
            person.id !== me.id && person.active !== false
        )
      );
    } catch {
      // Only sharing and the "Bring Back" buttons need this.
    }
  }, [apiFetch, me.id]);

  useEffect(() => {
    loadRemoved();
  }, [loadRemoved]);

  const openForm = (next: 'new' | EnvKey | null, currentName = '') => {
    setForm(next);
    setName(currentName);
    setAmount('');
    setConfirmRemove(false);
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
      if (!result.id) await loadRemoved();
    }
    setBusy(false);
  };

  const share = async (list: string, id: string, on: boolean) => {
    setBusy(true);
    const result = await postPeople(apiFetch, { action: 'share', list, id, on });
    setError(result.error ?? null);
    if (!result.error) await loadRemoved();
    setBusy(false);
  };

  const errorText = error && (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {error}
    </p>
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
        aria-label="Lists"
        className="bg-ui-0 w-full max-w-md max-h-full rounded-2xl p-4 shadow-2xl space-y-3 overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ui-900">Open a List</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lists"
            className="p-1 text-ui-400 hover:text-ui-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ul className="rounded-xl border border-ui-200 divide-y divide-ui-100">
          {lists.map((list) => (
            <li key={list.id}>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-current={!openShort && list.id === envKey}
                  onClick={() => onOpen(list.id)}
                  className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-3 text-left"
                >
                  <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${
                      looks[list.id] ? THEMES[looks[list.id]].bar : DOTS[list.color]
                    }`}
                  />
                  <span className="truncate text-sm font-semibold text-ui-900">
                    {listLabel(list)}
                  </span>
                  {!openShort && list.id === envKey && <Check className="shrink-0 w-4 h-4 text-ui-500" />}
                </button>
                {list.own && list.budget_of && me.can_record && (
                  <button
                    type="button"
                    aria-label={`Change ${list.name}`}
                    onClick={() =>
                      form === list.id ? openForm(null) : openForm(list.id, list.name)
                    }
                    className="shrink-0 p-3 text-ui-400 hover:text-ui-600"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>
              {form === list.id && (
                <form
                  className="px-3 pb-3 space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    change({ action: 'update_budget', id: list.id, name });
                  }}
                >
                  <input
                    type="text"
                    aria-label="Budget name"
                    maxLength={20}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={fieldClass}
                  />
                  {people.length > 0 && !confirmRemove && (
                    <div>
                      <span className="block text-xs font-bold text-ui-700">Share With</span>
                      <p className="mb-1.5 text-[11px] text-ui-500">
                        They can see and change this budget only, not your list.
                      </p>
                      <SharePills
                        people={people}
                        sharedWith={sharedWith[list.id] ?? []}
                        disabled={busy}
                        onShare={(id, on) => share(list.id, id, on)}
                      />
                    </div>
                  )}
                  {confirmRemove && (
                    <p className="text-xs text-ui-700">
                      Remove {list.name}? Its entries are kept, and you can bring it back from
                      here.
                    </p>
                  )}
                  {errorText}
                  <div className="flex gap-2">
                    {confirmRemove ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            change({ action: 'update_budget', id: list.id, removed: true })
                          }
                          className="flex-1 py-2 rounded-xl bg-rose-600 disabled:opacity-50 text-white text-xs font-semibold"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemove(false)}
                          className={smallButton}
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="submit"
                          disabled={busy || !name.trim()}
                          className={smallButton}
                        >
                          Save Name
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemove(true)}
                          className={smallButton}
                        >
                          Remove Budget
                        </button>
                      </>
                    )}
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>

        {allTrips.length > 0 && (
          <section aria-label="Short-Term Budgets">
            <h3 className="px-1 pb-1 text-xs font-bold text-ui-600">Short Term</h3>
            <ul className="rounded-xl border border-ui-200 divide-y divide-ui-100 empty:hidden">
              {shownTrips.map((trip) => (
                <li key={trip.id}>
                  <button
                    type="button"
                    aria-current={trip.id === openShort}
                    onClick={() => onOpenShort(trip.id)}
                    className="w-full flex items-center justify-between gap-2.5 px-3 py-3 text-left"
                  >
                    <span
                      className={`shrink-0 w-2.5 h-2.5 rounded-full ${THEMES[looks[trip.id]].bar}`}
                    />
                    <span className="flex-1 truncate text-sm font-semibold text-ui-900">
                      {trip.name}
                    </span>
                    <span className="shrink-0 text-[11px] text-ui-500">
                      {trip.end
                        ? formatTripDates(trip.start, trip.end)
                        : `Since ${formatTripDate(trip.start)}`}
                    </span>
                    {trip.id === openShort && (
                      <Check className="shrink-0 w-4 h-4 text-ui-500" />
                    )}
                  </button>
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

        {me.can_record &&
          removed.map((budget) => (
            <div key={budget.id} className="flex items-center justify-between gap-2 px-3">
              <span className="truncate text-xs text-ui-500">{budget.name} (removed)</span>
              <button
                type="button"
                disabled={busy}
                aria-label={`Bring Back ${budget.name}`}
                onClick={() => change({ action: 'update_budget', id: budget.id, removed: false })}
                className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-300 underline underline-offset-2"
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
                      type === option ? 'bg-emerald-600 text-white' : 'text-ui-600'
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
                      trip={null}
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
                Has its own entries, To Buy and monthly amount. Private until you share it in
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
                className="w-full py-2.5 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-sm font-semibold"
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
      </div>
    </div>
  );
}
