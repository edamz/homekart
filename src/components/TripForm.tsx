'use client';

import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { NAME_PILLS } from '@/lib/themes';
import type { TripPerson, TripWithItems } from '@/lib/trip-types';
import type { SendTrip } from '@/lib/use-trips';

export interface Look {
  btnPrimary: string;
  btnIcon: string;
  focusBorder: string;
  activeText: string;
}

export const cardClass = 'bg-ui-0 rounded-xl border border-ui-200 shadow-sm';
export const labelClass = 'block text-xs font-semibold text-ui-600';
export const fieldClass =
  'w-full min-w-0 rounded-xl border border-ui-300 bg-ui-0 p-2.5 text-base font-normal text-ui-900 focus:outline-none';
/** iPhones let a date grow past its box unless its own look is taken off. */
export const dateClass = `${fieldClass} min-h-[2.875rem] appearance-none text-left`;
export const plainButton =
  'rounded-xl border border-ui-300 bg-ui-0 px-3 py-2.5 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
export const mainButton = 'rounded-xl px-3 py-2.5 text-sm font-semibold disabled:opacity-50';

export function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {text}
    </p>
  ) : null;
}

/** Asks again before deleting. */
export function DeleteButton({
  label,
  busy,
  onDelete,
}: {
  label: string;
  busy: boolean;
  onDelete: () => void;
}) {
  const [asked, setAsked] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => (asked ? onDelete() : setAsked(true))}
      onBlur={() => setAsked(false)}
      className={
        asked
          ? 'rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50'
          : 'rounded-xl px-3 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300 disabled:opacity-50'
      }
    >
      {asked ? 'Tap Again to Delete' : label}
    </button>
  );
}

/** Starts a budget, or changes one. */
export default function TripForm({
  trip,
  people,
  myId,
  today,
  ui,
  onSend,
  onDone,
  onCancel,
}: {
  /** The one to change, or null to start one. */
  trip: TripWithItems | null;
  people: TripPerson[];
  myId: string;
  today: string;
  ui: Look;
  onSend: SendTrip;
  /** Called with the budget's id, or null once it is deleted. */
  onDone: (id: string | null) => void;
  onCancel: (() => void) | null;
}) {
  const [id] = useState(() => trip?.id ?? crypto.randomUUID());
  const owner = trip?.owner ?? myId;
  const [name, setName] = useState(trip?.name ?? '');
  const [budget, setBudget] = useState(trip?.budget ? String(trip.budget) : '');
  const [start, setStart] = useState(trip?.start ?? today);
  const [members, setMembers] = useState<string[]>(trip?.members ?? [myId]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const choices = people.filter((person) => person.allowed || trip?.members.includes(person.id));

  const send = async (body: Record<string, unknown>, next: string | null) => {
    setBusy(true);
    const problem = await onSend({ id, ...body });
    setBusy(false);
    setError(problem);
    if (!problem) onDone(next);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) send({ action: trip ? 'change' : 'start', name, budget, start, members }, id);
      }}
      className="space-y-3"
    >
      <label className={labelClass}>
        Name
        <input
          type="text"
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Trip to India"
          className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
        />
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className={labelClass}>
          Budget <span className="font-normal">(Optional)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="e.g. 15000"
            className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
          />
        </label>
        <label className={labelClass}>
          Starts
          <input
            type="date"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className={`mt-1 ${dateClass} ${ui.focusBorder}`}
          />
        </label>
      </div>
      <div role="group" aria-label="Who Can See and Add">
        <span className={labelClass}>Who Can See and Add</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {choices.map((person) => {
            const on = members.includes(person.id);
            return (
              <button
                key={person.id}
                type="button"
                aria-pressed={on}
                disabled={person.id === owner}
                onClick={() =>
                  setMembers(
                    on ? members.filter((other) => other !== person.id) : [...members, person.id]
                  )
                }
                className={`flex max-w-full items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  on ? NAME_PILLS[person.color] : 'bg-ui-100 text-ui-500'
                }`}
              >
                {on && <Check className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{person.name}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-ui-500">
          Only people an admin has put in the beta can be chosen.
        </p>
      </div>
      <Problem text={error} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className={`flex-1 ${mainButton} ${ui.btnPrimary}`}
        >
          {busy ? 'Saving...' : trip ? 'Save' : 'Start'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={plainButton}>
            Cancel
          </button>
        )}
      </div>
      {trip && (
        <div className="border-t border-ui-100 pt-1 text-center">
          <DeleteButton
            label="Delete This Budget"
            busy={busy}
            onDelete={() => send({ action: 'remove' }, null)}
          />
        </div>
      )}
    </form>
  );
}
