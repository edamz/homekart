'use client';

import React, { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import NamePill from '@/components/NamePill';
import { EditForm } from '@/components/SpendingParts';
import {
  cardClass,
  dateClass,
  fieldClass,
  labelClass,
  mainButton,
  Problem,
  type Look,
} from '@/components/TripForm';
import { round, sum } from '@/lib/report';
import { DOTS } from '@/lib/themes';
import { cardPayments, overspends, shareMoney, totalIn } from '@/lib/trip-money';
import {
  formatTripDate,
  HOME_CURRENCY,
  type TripMoney,
  type TripPerson,
  type TripWithItems,
} from '@/lib/trip-types';
import type { SendTrip } from '@/lib/use-trips';

/** Who can have put money in: everyone in the budget, and whoever did before. */
export function putters(trip: TripWithItems, people: TripPerson[]): TripPerson[] {
  const since = [...trip.money, ...cardPayments(trip), ...overspends(trip)];
  return people.filter(
    ({ id }) => trip.members.includes(id) || id in trip.put_in || since.some(({ by }) => by === id)
  );
}

/** Records money put in along the way: how much, and who it is from. */
export function AddMoney({
  trip,
  people,
  myId,
  today,
  ui,
  onAdd,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  myId: string;
  today: string;
  ui: Look;
  onAdd: (money: Omit<TripMoney, 'added'>) => Promise<string | null>;
}) {
  const from = people.filter(({ id }) => trip.members.includes(id));
  const [amount, setAmount] = useState('');
  const [by, setBy] = useState<string | null>(from.length === 1 ? myId : null);
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Kept until it is saved or changed, so sending it again can't add it twice. */
  const idRef = useRef<string | null>(null);
  const change = (work: () => void) => {
    work();
    idRef.current = null;
    setError(null);
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!(Number(amount) > 0)) return setError('Enter how much was put in.');
    if (!by) return setError('Choose who it is from.');
    idRef.current ??= crypto.randomUUID();
    setBusy(true);
    const problem = await onAdd({ id: idRef.current, by, amount: Number(amount), date });
    setBusy(false);
    setError(problem);
    if (problem) return;
    idRef.current = null;
    setAmount('');
  };

  return (
    <form onSubmit={add} aria-label="Add Money" className="space-y-2.5">
      <label className={labelClass}>
        {trip.currency ? `Amount in ${HOME_CURRENCY}` : 'Amount'}
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          autoFocus
          value={amount}
          onChange={(e) => change(() => setAmount(e.target.value))}
          placeholder="e.g. 5000"
          className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
        />
      </label>
      {from.length > 1 && (
        <div role="group" aria-label="From">
          <span className={labelClass}>From</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {from.map(({ id, name }) => (
              <button
                key={id}
                type="button"
                aria-pressed={by === id}
                onClick={() => change(() => setBy(id))}
                className={`max-w-full truncate rounded-full border px-3.5 py-2 text-xs font-semibold ${
                  by === id
                    ? 'border-ui-900 bg-ui-900 text-ui-0'
                    : 'border-ui-300 bg-ui-0 text-ui-700'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className={labelClass}>
        Day
        <input
          type="date"
          required
          value={date}
          onChange={(e) => change(() => setDate(e.target.value))}
          className={`mt-1 ${dateClass} ${ui.focusBorder}`}
        />
      </label>
      {trip.budget !== null && totalIn(trip) === 0 && (
        <p className="text-xs text-ui-600">
          The budget will be what everyone puts in, not the {trip.budget.toLocaleString()} set now.
          If that money is already there, enter it first in Budget Settings, under Money In.
        </p>
      )}
      <Problem text={error} />
      <button type="submit" disabled={busy} className={`w-full ${mainButton} ${ui.btnPrimary}`}>
        {busy ? 'Saving...' : 'Add Money'}
      </button>
    </form>
  );
}

/** Changes money that was put in. */
export function MoneyForm({
  money,
  from,
  ui,
  onSend,
  onClose,
}: {
  money: TripMoney;
  from: TripPerson[];
  ui: Look;
  onSend: SendTrip;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(String(money.amount));
  const [by, setBy] = useState(money.by);
  const [date, setDate] = useState(money.date);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const problem = await onSend({ action: 'change_money', money_id: money.id, amount, by, date });
    setBusy(false);
    setError(problem);
    if (!problem) onClose();
  };
  return (
    <EditForm
      name="Money In"
      amount={amount}
      onAmount={setAmount}
      date={date}
      onDate={setDate}
      dateRequired
      ui={ui}
      busy={busy}
      error={error}
      onSave={save}
      onClose={onClose}
      fields={
        from.length > 1 && (
          <label className={`col-span-2 ${labelClass}`}>
            From
            <select
              value={by}
              onChange={(e) => setBy(e.target.value)}
              className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
            >
              {from.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
        )
      }
    />
  );
}

/** What everyone put in, their percent, and how what is left is shared by it. */
export default function MoneyIn({
  trip,
  people,
  canEdit,
  ui,
  onSend,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  canEdit: boolean;
  ui: Look;
  onSend: SendTrip;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { total, left, cashSpent, people: puts } = shareMoney(trip);
  const cards = cardPayments(trip);
  if (total === 0) return null;
  const personOf = (id: string) => people.find((person) => person.id === id);
  const nameOf = (id: string) => personOf(id)?.name ?? 'Someone Removed';
  const recorded = [
    ...[
      ...trip.money.map((money) => ({ ...money, isOver: false })),
      ...overspends(trip).map((over) => ({ ...over, isOver: true })),
    ].sort((a, b) => b.date.localeCompare(a.date) || b.added.localeCompare(a.added)),
    ...Object.entries(trip.put_in).map(([by, amount]) => ({
      id: `start-${by}`,
      by,
      amount,
      date: trip.start,
      isOver: false,
    })),
  ];
  const isShared = puts.length > 1 && (left !== 0 || puts.some(({ done }) => done !== 0));
  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const problem = await onSend(body);
    setBusy(false);
    setError(problem);
  };

  return (
    <section aria-label="Money In" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-ui-700">Money In</h2>
        <strong className="text-lg font-extrabold tabular-nums text-ui-900">
          {total.toLocaleString()}
        </strong>
      </div>
      <div className="mt-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-ui-200">
        {puts.map(({ id, percent }) => (
          <span
            key={id}
            className={DOTS[personOf(id)?.color ?? 'emerald']}
            style={{ width: `${percent}%` }}
          />
        ))}
      </div>
      <ul aria-label="Who Put In What" className="mt-2.5 space-y-1.5">
        {puts.map(({ id, amount, percent }) => (
          <li key={id} className="flex items-center gap-2 text-sm tabular-nums">
            <span className="min-w-0 flex-1">
              <NamePill person={personOf(id)} />
            </span>
            <span className="text-ui-700">{amount.toLocaleString()}</span>
            <strong className="w-14 shrink-0 text-right text-ui-900">{percent}%</strong>
          </li>
        ))}
      </ul>
      <dl
        aria-label="Cash"
        className="mt-3 grid grid-cols-3 gap-2 border-t border-ui-100 pt-3 text-center"
      >
        {[
          ['Cash In', round(cashSpent + left)],
          ['Cash Spent', cashSpent],
          ['Cash Left', left],
        ].map(([label, amount]) => (
          <div key={label} className="min-w-0 rounded-lg bg-ui-100 px-1 py-1.5">
            <dt className="text-[11px] text-ui-600">{label}</dt>
            <dd className="text-sm font-bold tabular-nums text-ui-900">
              {amount.toLocaleString()}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 border-t border-ui-100 pt-2.5">
        <h3 className="text-xs font-bold text-ui-600">Recorded</h3>
        <ul aria-label="Recorded" className="mt-1.5 space-y-1.5 text-xs text-ui-600">
          {recorded.map(({ id, by, amount, date, isOver }) => (
            <li key={id} className="flex items-baseline gap-2">
              <span className="w-12 shrink-0">{formatTripDate(date, false)}</span>
              <span className="min-w-0 flex-1 break-words">
                From <strong className="text-ui-900">{nameOf(by)}</strong>
                {isOver && ' · Cash had run out'}
              </span>
              <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                +{amount.toLocaleString()}
              </strong>
            </li>
          ))}
          {puts.map(({ id }) => {
            // Together, as there can be one for nearly everything bought.
            const paid = cards.filter(({ by }) => by === id);
            return (
              paid.length > 0 && (
                <li key={`card-${id}`} className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 break-words">
                    Paid by <strong className="text-ui-900">{nameOf(id)}</strong> · Card or
                    Transfer, {paid.length} {paid.length === 1 ? 'item' : 'items'}
                  </span>
                  <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{sum(paid.map(({ amount }) => amount)).toLocaleString()}
                  </strong>
                </li>
              )
            );
          })}
        </ul>
      </div>
      {isShared && (
        <div className="mt-3 border-t border-ui-100 pt-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-bold text-ui-700">
              {trip.end ? 'Share the Surplus' : 'Surplus So Far'}
            </h3>
            <strong className="text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
              {left.toLocaleString()}
            </strong>
          </div>
          <ul aria-label="Shares" className="mt-2 space-y-2">
            {puts.map(({ id, percent, due, done, rest }) =>
              trip.end ? (
                <li
                  key={id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-ui-100 px-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-xs text-ui-700">
                      <strong className="text-ui-900">{nameOf(id)}</strong>{' '}
                      {(rest || done) < 0 ? 'sends' : 'gets back'}
                    </span>
                    <span className="block text-lg font-extrabold tabular-nums text-ui-900">
                      {Math.abs(rest || done).toLocaleString()}
                    </span>
                    {rest !== 0 && done !== 0 && (
                      <span className="block text-[11px] text-ui-500">
                        {Math.abs(done).toLocaleString()} already{' '}
                        {done < 0 ? 'received' : 'returned'}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                    {rest === 0 && done !== 0 && (
                      <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        {done < 0 ? 'Received' : 'Returned'}
                      </span>
                    )}
                    {canEdit && done !== 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Undo for ${nameOf(id)}`}
                        onClick={() => send({ action: 'undo_return', by: id })}
                        className="py-2 text-ui-600 underline underline-offset-2 disabled:opacity-50"
                      >
                        Undo
                      </button>
                    )}
                    {canEdit && rest !== 0 && due !== 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Mark ${rest < 0 ? 'received' : 'returned'}: ${nameOf(id)}`}
                        onClick={() => send({ action: 'return', by: id, amount: due })}
                        className={`h-9 rounded-full px-3 disabled:opacity-50 ${ui.btnPrimary}`}
                      >
                        {rest < 0 ? 'Mark Received' : 'Mark Returned'}
                      </button>
                    )}
                  </span>
                </li>
              ) : (
                <li key={id} className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="min-w-0 break-words text-ui-600">
                    <strong className="text-ui-900">{nameOf(id)}</strong> · {percent}%
                    {done !== 0 &&
                      ` · ${Math.abs(done).toLocaleString()} already ${done < 0 ? 'received' : 'returned'}`}
                  </span>
                  <strong className="text-sm tabular-nums text-ui-900">
                    {Math.abs(due).toLocaleString()}
                  </strong>
                </li>
              )
            )}
          </ul>
        </div>
      )}
      <Problem text={error} />
    </section>
  );
}
