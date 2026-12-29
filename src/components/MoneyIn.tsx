'use client';

import React, { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import NamePill from '@/components/NamePill';
import { EditForm } from '@/components/SpendingParts';
import {
  cardClass,
  fieldClass,
  labelClass,
  mainButton,
  Problem,
  type Look,
} from '@/components/TripForm';
import { round } from '@/lib/report';
import { DOTS } from '@/lib/themes';
import { budgetOf, onlineMoney, overspends, planOf, shareMoney } from '@/lib/trip-money';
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
  const since = [
    ...trip.money.flatMap(({ by, to }) => [by, to]),
    ...overspends(trip).map(({ by }) => by),
    ...onlineMoney(trip).map(({ id }) => id),
  ];
  return people.filter(
    ({ id }) => trip.members.includes(id) || id in trip.put_in || since.includes(id)
  );
}

/** A choice of one, as pills in a row. */
function Pills({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: Array<{ id: string; name: string }>;
  value: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-start gap-2">
      <span className={`w-9 shrink-0 pt-2 ${labelClass}`}>{label}</span>
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {options.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onPick(id)}
            className={`max-w-full truncate rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              value === id
                ? 'border-ui-900 bg-ui-900 text-ui-0'
                : 'border-ui-300 bg-ui-0 text-ui-700'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

const WAYS = [
  { id: 'online', name: 'Online' },
  { id: 'cash', name: 'Cash' },
];

/** Who usually pays: whoever was sent money last, or has paid the most online. */
function usualPayer(trip: TripWithItems): string | null {
  const last = trip.money
    .filter(({ to }) => to)
    .sort((a, b) => a.added.localeCompare(b.added))
    .pop();
  if (last?.to) return last.to;
  const paid = new Map<string, number>();
  for (const { by, amount, cash } of trip.items) {
    if (!cash) paid.set(by, (paid.get(by) ?? 0) + amount);
  }
  return [...paid].sort(([, a], [, b]) => b - a)[0]?.[0] ?? null;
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
  // On your own there is nobody to send it to.
  const [isOnline, setIsOnline] = useState(from.length > 1);
  const [to, setTo] = useState<string | null>(null);
  const others = from.filter(({ id }) => id !== by);
  const isOther = (id: string | null) => others.some((other) => other.id === id);
  const usual = usualPayer(trip);
  /** Who was tapped, or the likely one until then. */
  const sentTo = isOther(to)
    ? to
    : by && isOther(usual)
      ? usual
      : others.length === 1
        ? others[0].id
        : null;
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
    if (isOnline && !sentTo) return setError('Choose who it was sent to.');
    idRef.current ??= crypto.randomUUID();
    setBusy(true);
    const problem = await onAdd({
      id: idRef.current,
      by,
      ...(isOnline && sentTo ? { to: sentTo } : {}),
      amount: Number(amount),
      date,
    });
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
        <>
          <Pills label="From" options={from} value={by} onPick={(id) => change(() => setBy(id))} />
          <Pills
            label="Sent"
            options={WAYS}
            value={isOnline ? 'online' : 'cash'}
            onPick={(id) => change(() => setIsOnline(id === 'online'))}
          />
          {isOnline && by && (
            <Pills
              label="To"
              options={others}
              value={sentTo}
              onPick={(id) => change(() => setTo(id))}
            />
          )}
        </>
      )}
      <label className={`flex items-center gap-2 ${labelClass}`}>
        <span className="w-9 shrink-0">Day</span>
        <input
          type="date"
          required
          value={date}
          onChange={(e) => change(() => setDate(e.target.value))}
          className={`rounded-lg border border-ui-300 bg-ui-0 px-2 py-1 text-base pc:text-sm font-normal text-ui-900 focus:outline-none ${ui.focusBorder}`}
        />
      </label>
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
  /** Who it was sent to online, or nobody when it was cash. */
  const [to, setTo] = useState(money.to ?? '');
  const others = from.filter(({ id }) => id !== by);
  const [date, setDate] = useState(money.date);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const problem = await onSend({
      action: 'change_money',
      money_id: money.id,
      amount,
      by,
      to: to || null,
      date,
    });
    setBusy(false);
    setError(problem);
    if (!problem) onClose();
  };
  return (
    <EditForm
      name={money.to ? 'Transfer' : 'Money In'}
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
          <>
            <label className={labelClass}>
              From
              <select
                value={by}
                onChange={(e) => {
                  setBy(e.target.value);
                  // Nobody sends money to themselves.
                  if (e.target.value === to) setTo('');
                }}
                className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
              >
                {from.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Sent To
              <select
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
              >
                <option value="">Nobody (Cash)</option>
                {others.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )
      }
    />
  );
}

export function Tiles({ label, tiles }: { label: string; tiles: Array<[string, number]> }) {
  return (
    <dl
      aria-label={label}
      className={`mt-1.5 grid gap-2 text-center ${tiles.length > 2 ? 'grid-cols-3' : 'grid-cols-2'}`}
    >
      {tiles.map(([name, amount]) => (
        <div key={name} className="min-w-0 rounded-lg bg-ui-100 px-1 py-1.5">
          <dt className="text-[11px] text-ui-600">{name}</dt>
          <dd className="text-sm font-bold tabular-nums text-ui-900">{amount.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What each person planned to give, and what is still to come. */
function Plan({ trip, people }: { trip: TripWithItems; people: TripPerson[] }) {
  const plan = planOf(trip);
  if (!plan.hasPlan) return null;
  const order = (id: string) => people.findIndex((person) => person.id === id);
  return (
    <section aria-label="Plan" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-ui-700">Plan</h2>
        <strong className="text-lg font-extrabold tabular-nums text-ui-900">
          {budgetOf(trip)?.toLocaleString()}
        </strong>
      </div>
      <table className="mt-1 w-full table-fixed text-right text-sm tabular-nums">
        <thead>
          <tr className="text-[11px] text-ui-600">
            <th className="w-[31%]">
              <span className="sr-only">Name</span>
            </th>
            <th className="py-1 font-normal">Planned</th>
            <th className="font-normal">Given</th>
            <th className="font-normal">To Give</th>
          </tr>
        </thead>
        <tbody>
          {plan.people
            .sort((a, b) => order(a.id) - order(b.id))
            .map(({ id, planned, given, rest }) => (
              <tr key={id}>
                <th className="py-1 text-left font-normal">
                  <NamePill person={people.find((person) => person.id === id)} />
                </th>
                <td className="text-ui-700">{planned.toLocaleString()}</td>
                <td className="text-ui-900">{given.toLocaleString()}</td>
                <td
                  className={`font-bold ${
                    rest > 0
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {rest > 0 ? (
                    rest.toLocaleString()
                  ) : (
                    <Check aria-label="Done" className="ml-auto h-4 w-4" strokeWidth={3} />
                  )}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </section>
  );
}

type MoneyProps = {
  trip: TripWithItems;
  people: TripPerson[];
  canEdit: boolean;
  ui: Look;
  onSend: SendTrip;
};

export default function MoneyIn(props: MoneyProps) {
  return (
    <>
      <Plan trip={props.trip} people={props.people} />
      {shareMoney(props.trip).total > 0 && <Given {...props} />}
    </>
  );
}

/** What everyone gave, their percent, and how what is left is shared by it. */
function Given({ trip, people, canEdit, ui, onSend }: MoneyProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { total, left, cash, people: puts } = shareMoney(trip);
  const online = onlineMoney(trip);
  const personOf = (id: string) => people.find((person) => person.id === id);
  const nameOf = (id: string) => personOf(id)?.name ?? 'Someone Removed';
  const recorded = [
    ...trip.money.map((money) => ({ ...money, isOver: false })),
    ...overspends(trip).map((over) => ({ ...over, to: undefined, isOver: true })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.added.localeCompare(a.added));
  const isShared = puts.length > 1 && (left !== 0 || puts.some(({ done }) => done !== 0));
  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const problem = await onSend(body);
    setBusy(false);
    setError(problem);
  };

  return (
    <section aria-label="Money Given" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-ui-700">Money Given</h2>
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
      <ul aria-label="Who Gave What" className="mt-2.5 space-y-1.5">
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
      {online
        .filter(({ received }) => received > 0)
        .map(({ id, received, sent, paid, own, held }) => (
          <div key={id} className="mt-3 border-t border-ui-100 pt-2.5">
            <h3 className="text-xs font-bold text-ui-600">Online · {nameOf(id)} Pays</h3>
            <Tiles
              label={`Online, ${nameOf(id)}`}
              tiles={[
                ['Received', received],
                ['Paid', round(paid + sent)],
                held > 0 ? ['Still Held', held] : ['From Own', own],
              ]}
            />
          </div>
        ))}
      {(cash.in > 0 || cash.spent > 0) && (
        <div className="mt-3 border-t border-ui-100 pt-2.5">
          <h3 className="text-xs font-bold text-ui-600">Cash</h3>
          <Tiles
            label="Cash"
            tiles={[
              ['Cash In', cash.in],
              ['Cash Spent', cash.spent],
              ['Cash Left', cash.left],
            ]}
          />
        </div>
      )}
      <div className="mt-3 border-t border-ui-100 pt-2.5">
        <h3 className="text-xs font-bold text-ui-600">Recorded</h3>
        <ul aria-label="Recorded" className="mt-1.5 space-y-1.5 text-xs text-ui-600">
          {recorded.map(({ id, by, to, amount, date, isOver }) => (
            <li key={id} className="flex items-baseline gap-2">
              <span className="w-12 shrink-0">{formatTripDate(date, false)}</span>
              <span className="min-w-0 flex-1 break-words">
                {!to && 'From '}
                <strong className="text-ui-900">{nameOf(by)}</strong>
                {to && (
                  <>
                    {' '}
                    to <strong className="text-ui-900">{nameOf(to)}</strong>
                  </>
                )}
                {!isOver && ` · ${to ? 'Online' : 'Cash'}`}
                {isOver && ' · Cash had run out'}
              </span>
              <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                +{amount.toLocaleString()}
              </strong>
            </li>
          ))}
          {online.map(({ id, sent, paid, own }) => {
            // Together, as nearly everything can be paid online. Less what they were sent.
            const amount = round(Math.min(paid, own - Math.min(own, sent)));
            return (
              amount > 0 && (
                <li key={`online-${id}`} className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 break-words">
                    Paid by <strong className="text-ui-900">{nameOf(id)}</strong> · Online, own
                    money
                  </span>
                  <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{amount.toLocaleString()}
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
