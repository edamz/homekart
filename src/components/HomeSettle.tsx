'use client';

import React, { useState } from 'react';
import { Check } from 'lucide-react';
import type { HomeCollectionProps } from '@/components/HomeCollection';
import { fieldClass } from '@/components/SignIn';
import { shareOut } from '@/lib/home-money';
import { saidSent } from '@/lib/home-part';
import type { PersonColor } from '@/lib/people-types';
import { NAME_PILLS } from '@/lib/themes';

const round = (value: number) => Math.round(value * 100) / 100;
const figure = (amount: number) => amount.toLocaleString();
const mainButton =
  'flex-1 py-2 px-3 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold';
const otherButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const linkButton = 'py-1 text-xs font-semibold disabled:opacity-50';

function Line({ label, amount, strong }: { label: string; amount: number; strong?: boolean }) {
  return (
    <div
      className={`flex justify-between gap-2 ${
        strong ? 'mt-1 pt-1 border-t border-ui-200 font-semibold text-ui-900' : ''
      }`}
    >
      <dt>{label}</dt>
      <dd className="font-semibold text-ui-800">{figure(amount)}</dd>
    </div>
  );
}

/**
 * Settles the month before, ahead of this month's budget. Unused grocery money
 * goes in, what people paid from their own pocket comes out. What is left is
 * paid back or forwarded, and a shortfall made up, split equally.
 */
export default function HomeSettle({
  people,
  shares,
  gives,
  carry,
  lastMonth,
  holder,
  month,
  formatMonth,
  onOpenMonth,
  canEdit,
  parts: partStates,
  busy,
  onChange,
}: HomeCollectionProps) {
  const [editing, setEditing] = useState(false);
  /** What each person adds, or null while it is what the app works out. */
  const [entered, setValues] = useState<Record<string, string> | null>(null);
  const from = carry?.from ?? lastMonth?.month;
  if (!from) return null;
  const isEven =
    lastMonth?.left === 0 && Object.values(lastMonth.groceries).every((amount) => amount === 0);
  if (!carry && isEven) return null;

  const lastName = formatMonth(from).split(' ')[0];
  const holderName = holder?.name ?? 'Home';
  const nameOf = (id: string) =>
    [...people, ...shares, ...(lastMonth?.contributed ?? [])].find((other) => other.id === id)
      ?.name ?? 'Someone';
  const pill = (id: string) => {
    const color: PersonColor | undefined = people.find((person) => person.id === id)?.color;
    return (
      <span
        className={`min-w-0 truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
          color ? NAME_PILLS[color] : 'bg-ui-100 text-ui-700'
        }`}
      >
        {nameOf(id)}
      </span>
    );
  };
  const isOpen = !carry || (editing && carry.how === 'short');
  const left = isOpen && lastMonth ? lastMonth.left : (carry?.left ?? 0);
  const isShort = left < 0;

  const heading = (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="text-sm font-bold text-ui-700">
        {isOpen ? `Settle ${lastName}${lastMonth?.so_far ? ' So Far' : ''}` : `${lastName} Settled`}
      </h2>
      <span
        className={`text-right text-2xl font-extrabold tabular-nums ${
          isShort ? 'text-rose-600 dark:text-rose-400' : 'text-ui-900'
        }`}
      >
        {figure(Math.abs(left))}{' '}
        <span className="text-xs font-semibold">{isShort ? 'short' : 'left'}</span>
      </span>
    </div>
  );
  const card = (content: React.ReactNode) => (
    <section aria-label="Settle" className="p-4 bg-ui-0 rounded-xl border border-ui-200 shadow-sm">
      {heading}
      {content}
      {lastMonth !== null && lastMonth.not_sent > 0 && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-ui-100 px-3 py-2 text-xs text-ui-600">
          <span>
            {figure(lastMonth.not_sent)} was not marked received in {lastName}, so it isn&apos;t
            counted.
          </span>
          <button
            type="button"
            onClick={() => onOpenMonth(from)}
            className="shrink-0 py-1 font-semibold underline underline-offset-2"
          >
            Open {lastName}
          </button>
        </div>
      )}
    </section>
  );

  /** How the total was reached. */
  const sums = lastMonth && (
    <dl className="mt-1.5 space-y-0.5 text-xs text-ui-600 tabular-nums">
      <Line label={`With ${holderName} after bills`} amount={lastMonth.pot} />
      {Object.entries(lastMonth.groceries)
        .filter(([, amount]) => amount !== 0)
        .map(([id, amount]) => (
          <Line
            key={id}
            label={
              amount > 0
                ? `${nameOf(id)} has left from groceries`
                : `${nameOf(id)} paid from own pocket`
            }
            amount={amount}
          />
        ))}
    </dl>
  );

  if (isOpen && !canEdit) return card(sums);

  if (isOpen && isShort) {
    const rows = [
      ...people.filter((person) => person.active || shares.some((share) => share.id === person.id)),
      ...shares.filter((share) => !people.some((person) => person.id === share.id)),
    ].map(({ id }) => ({ id, share: shares.find((share) => share.id === id) }));
    const contributed = lastMonth?.contributed ?? [];
    const values =
      entered ??
      Object.fromEntries(
        Object.entries(shareOut(-left, contributed)).map(([id, amount]) => [id, String(amount)])
      );
    const missing = round(
      -left - rows.reduce((sum, row) => sum + (Number(values[row.id]) || 0), 0)
    );
    const save = async (extras: Record<string, string>) => {
      if (await onChange({ action: 'balance', extras })) setEditing(false);
    };
    return card(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(values);
        }}
      >
        {sums}
        <p className="mt-2 text-xs text-ui-600">
          Split equally between everyone who contributed. Change any amount if you like.
        </p>
        <ul className="mt-2 space-y-2">
          {rows.map(({ id, share }) => {
            const sends = round(
              (share?.amount ?? 0) - (gives[id] ?? 0) + (Number(values[id]) || 0)
            );
            return (
              <li key={id} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="flex">{pill(id)}</span>
                  {sends > 0 && id !== holder?.id && (
                    <span className="mt-0.5 block text-[11px] text-ui-500 tabular-nums">
                      Sends {figure(sends)} in all for {month}
                    </span>
                  )}
                </span>
                <span className="w-32 shrink-0">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="0"
                    aria-label={`${nameOf(id)} adds`}
                    value={values[id] ?? ''}
                    onChange={(e) => setValues({ ...values, [id]: e.target.value })}
                    className={`text-right tabular-nums ${fieldClass}`}
                  />
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          {entered ? (
            <button
              type="button"
              onClick={() => setValues(null)}
              className={`${linkButton} text-emerald-700 dark:text-emerald-300`}
            >
              Split Equally Again
            </button>
          ) : (
            <span />
          )}
          <span
            role="status"
            className={`font-semibold tabular-nums ${
              missing > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-ui-700'
            }`}
          >
            {missing > 0
              ? `${figure(missing)} still to cover`
              : missing < 0
                ? `${figure(-missing)} more than needed`
                : 'All covered'}
          </span>
        </div>
        <div className="mt-2 flex gap-2">
          <button
            type="submit"
            disabled={busy || !Object.values(values).some((value) => Number(value) > 0)}
            className={mainButton}
          >
            Save
          </button>
          {carry ? (
            <button type="button" onClick={() => setEditing(false)} className={otherButton}>
              Cancel
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => save({})} className={otherButton}>
              Take from {month}
            </button>
          )}
        </div>
      </form>
    );
  }

  if (isOpen && lastMonth) {
    const parts = Object.entries(shareOut(left, lastMonth.contributed));
    return card(
      <>
        {sums}
        {parts.length > 0 && (
          <>
            <p className="mt-2 text-xs text-ui-600">
              Split equally between everyone who contributed:
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {parts.map(([id, amount]) => (
                <li key={id} className="flex items-center gap-2 text-xs tabular-nums">
                  {pill(id)}
                  <strong className="ml-auto text-sm text-ui-900">{figure(amount)}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onChange({ action: 'settle', how: 'pay' })}
            className={mainButton}
          >
            {left > 0 ? 'Pay It Back' : 'Settle'}
          </button>
          {left > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChange({ action: 'settle', how: 'forward' })}
              className={otherButton}
            >
              Forward to {month}
            </button>
          )}
        </div>
        {left > 0 && (
          <p className="mt-1.5 text-[11px] text-ui-500">
            Paid back, everyone sends their normal amount for {month}. Forwarded, they send that
            much less.
          </p>
        )}
      </>
    );
  }
  if (!carry) return null;

  // An entry added or money sent late changes how that month came out.
  const isOld = lastMonth !== null && lastMonth.left !== carry.left;
  const changed = shares.filter((share) => share.extra);
  const added = changed.reduce((sum, share) => sum + (share.extra ?? 0), 0);
  const missing = carry.how === 'short' ? round(-carry.left - added) : 0;
  const update = () => {
    if (!lastMonth || lastMonth.left < 0 !== carry.left < 0)
      return onChange({ action: 'unsettle' });
    return onChange(
      carry.how === 'short'
        ? {
            action: 'balance',
            extras: Object.fromEntries(changed.map((share) => [share.id, share.extra])),
          }
        : { action: 'settle', how: carry.how }
    );
  };
  return card(
    <>
      {(changed.length > 0 || missing > 0) && (
        <dl className="mt-1.5 space-y-0.5 text-xs text-ui-600 tabular-nums">
          {changed.map(({ id, extra = 0 }) => (
            <Line
              key={id}
              label={`${nameOf(id)} ${extra > 0 ? 'adds' : 'sends less'} for ${month}`}
              amount={Math.abs(extra)}
            />
          ))}
          {missing > 0 && <Line label={`Taken from ${month}`} amount={missing} />}
        </dl>
      )}
      {carry.moves.length > 0 && (
        <ul className="mt-2 divide-y divide-ui-100 border-y border-ui-100">
          {carry.moves.map(({ id, name, amount, done }) => {
            // What they sent has this in it, or was that much less.
            const isSent = !done && saidSent(partStates, id);
            const kept = round(amount + (carry.back[id] ?? 0));
            const text = amount > 0 ? `${name} sends ${holderName}` : `${holderName} pays ${name}`;
            return (
              <li key={id} className="flex items-center gap-2 py-1.5 text-xs text-ui-700">
                <span className="min-w-0 flex-1">
                  {text}{' '}
                  <strong className="text-sm text-ui-900 tabular-nums">
                    {figure(Math.abs(amount))}
                  </strong>
                  {carry.how === 'pay' && carry.back[id] > 0 && kept !== 0 && (
                    <span className="block text-[11px] text-ui-500 tabular-nums">
                      {amount > 0
                        ? `${figure(kept)} left from groceries, less ${figure(carry.back[id])} share`
                        : `${figure(carry.back[id])} share, ${
                            kept > 0
                              ? `less ${figure(kept)} left from groceries`
                              : `plus ${figure(-kept)} paid from own pocket`
                          }`}
                    </span>
                  )}
                </span>
                {canEdit ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={done}
                    aria-label={`${text} ${figure(Math.abs(amount))}`}
                    title={done ? 'Undo' : undefined}
                    disabled={busy}
                    onClick={() => onChange({ action: 'moved', id, done: !done })}
                    className={`shrink-0 h-8 px-3 rounded-full font-semibold whitespace-nowrap flex items-center gap-1 transition active:scale-95 disabled:opacity-50 ${
                      done
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                        : isSent
                          ? 'bg-amber-400 text-amber-950'
                          : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                    {done
                      ? 'Done'
                      : isSent
                        ? amount > 0
                          ? 'Confirm Received'
                          : 'Confirm Done'
                        : 'Mark Done'}
                  </button>
                ) : (
                  <span className="font-semibold">{done ? 'Done' : 'Not Done Yet'}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {isOld && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-ui-100 px-3 py-2 text-xs text-ui-600">
          <span>
            {lastName} changed since: {figure(Math.abs(lastMonth.left))}{' '}
            {lastMonth.left < 0 ? 'short' : 'left'}
          </span>
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={update}
              className="shrink-0 py-1 font-semibold underline underline-offset-2 disabled:opacity-50"
            >
              Update
            </button>
          )}
        </div>
      )}
      {canEdit && (
        <div className="mt-1 -mb-1 flex gap-4">
          {carry.how === 'short' && lastMonth !== null && lastMonth.left < 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setValues(
                  changed.length === 0
                    ? null
                    : Object.fromEntries(changed.map((share) => [share.id, String(share.extra)]))
                );
                setEditing(true);
              }}
              className={`${linkButton} text-emerald-700 dark:text-emerald-300`}
            >
              {changed.length > 0 ? 'Change Amounts' : 'Share It Out Instead'}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setValues(null);
              setEditing(false);
              onChange({ action: 'unsettle' });
            }}
            className={`${linkButton} text-ui-600`}
          >
            Undo
          </button>
        </div>
      )}
    </>
  );
}
