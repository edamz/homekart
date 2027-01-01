'use client';

import { Check, Users } from 'lucide-react';
import React, { useState } from 'react';
import { figure, round, sum } from '@/lib/money';
import type { EnvKey, PersonColor } from '@/lib/people-types';
import { NAME_PILLS } from '@/lib/themes';

const EMPTY = { amount: '', keep: '' };
const inputClass =
  'block w-full min-w-0 rounded-xl border border-ui-300 bg-ui-0 tabular-nums text-ui-900 placeholder:text-ui-400 focus:border-accent-edge focus:outline-none';

function Step({
  number,
  done,
  title,
  about,
  children,
}: {
  number: number;
  done: boolean;
  title: string;
  about: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-ui-200 p-4">
      <div className="flex items-center gap-3">
        <span
          role="img"
          aria-label={done ? 'Done' : `Step ${number}`}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
            done ? 'bg-emerald-600 text-white' : 'border-2 border-ui-400 text-ui-600'
          }`}
        >
          {done ? <Check className="h-4 w-4" strokeWidth={3.5} /> : number}
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-extrabold leading-tight text-ui-900">{title}</h3>
          <p className="text-xs text-ui-500">{about}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** What a month of the home budget needs before it can be used, and nothing else. */
export default function HomeSetup({
  month,
  people,
  holder,
  spent,
  busy,
  onSave,
  onChoosePeople,
}: {
  /** Its name, such as January. */
  month: string;
  people: Array<{ id: EnvKey; name: string; color: PersonColor; active: boolean }>;
  /** Who the money is sent to. */
  holder: { id: EnvKey; name: string } | null;
  /** What has been spent in it already. */
  spent: number;
  busy: boolean;
  onSave: (plan: {
    amount: string;
    members: Array<{ id: EnvKey; amount: string; keep: string }>;
  }) => void;
  /** Opens who is in the home budget, for admins. */
  onChoosePeople?: () => void;
}) {
  const [budget, setBudget] = useState('');
  const [typed, setTyped] = useState<Record<EnvKey, { amount: string; keep: string }>>({});
  const rows = people
    .filter((person) => person.active)
    .map((person) => ({ ...person, ...(typed[person.id] ?? EMPTY) }));
  const total = Number(budget) || 0;
  const given = sum(rows.map(({ amount }) => Number(amount) || 0));
  const gap = round(total - given);
  const isBudgetDone = total > 0;
  const isMoneyDone = isBudgetDone && given > 0 && gap === 0;
  const isReady = isBudgetDone && given > 0;
  const put = (id: EnvKey, change: Partial<{ amount: string; keep: string }>) =>
    setTyped((now) => ({ ...now, [id]: { ...(now[id] ?? EMPTY), ...change } }));
  const columns = 'grid grid-cols-[minmax(0,1fr)_5.75rem_5.75rem] items-center gap-2';

  return (
    <form
      aria-label={`Set Up ${month}`}
      className="overflow-hidden rounded-2xl border border-ui-200 bg-ui-0 shadow-sm pc:max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        if (!isReady || busy) return;
        onSave({
          amount: budget,
          members: rows
            .filter(({ amount, keep }) => Number(amount) > 0 || Number(keep) > 0)
            .map(({ id, amount, keep }) => ({ id, amount, keep })),
        });
      }}
    >
      <div className="px-4 pb-3 pt-4">
        <h2 className="text-lg font-extrabold text-ui-900">Set Up {month}</h2>
        <p className="text-xs text-ui-500">
          {Number(isBudgetDone) + Number(isMoneyDone)} of 2 done
          {spent > 0 && ` · ${figure(spent)} spent so far`}
        </p>
      </div>
      <Step
        number={1}
        done={isBudgetDone}
        title="Monthly Budget"
        about="Everything the home needs this month"
      >
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="0"
          aria-label="Monthly Budget"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          className={`mt-3 px-3.5 py-2.5 !text-xl font-extrabold ${inputClass}`}
        />
      </Step>
      <Step
        number={2}
        done={isMoneyDone}
        title="Who Puts In Money"
        about="Leave empty for anyone who doesn't this month"
      >
        <div aria-hidden className={`mt-3 text-right text-xs font-semibold text-ui-500 ${columns}`}>
          <span />
          <span>Gives</span>
          <span>Keeps</span>
        </div>
        {rows.map(({ id, name, color, amount, keep }) => {
          const sends = round((Number(amount) || 0) - (Number(keep) || 0));
          return (
            <div key={id} role="group" aria-label={name} className={`mt-2 ${columns}`}>
              <div className="min-w-0">
                <span
                  className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 align-bottom text-sm font-semibold ${NAME_PILLS[color]}`}
                >
                  {name}
                </span>
                {holder && id !== holder.id && sends !== 0 && (
                  <span className="mt-0.5 block text-xs tabular-nums text-ui-600">
                    {sends > 0 ? `Sends ${holder.name}` : `Gets from ${holder.name}`}{' '}
                    <strong className="text-ui-900">{figure(Math.abs(sends))}</strong>
                  </span>
                )}
              </div>
              {(
                [
                  ['amount', 'gives', amount],
                  ['keep', 'keeps', keep],
                ] as const
              ).map(([key, label, value]) => (
                <input
                  key={key}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="0"
                  aria-label={`${name} ${label}`}
                  value={value}
                  onChange={(e) => put(id, { [key]: e.target.value })}
                  className={`px-2.5 py-2 text-right text-base font-bold ${inputClass}`}
                />
              ))}
            </div>
          );
        })}
        <p className="mt-2 text-xs text-ui-500">
          Keeps is the part of the budget they hold on to for groceries.
        </p>
        <p
          role="status"
          className={`mt-3 flex flex-wrap justify-between gap-x-3 rounded-xl px-3 py-2.5 text-sm font-bold tabular-nums ${
            isMoneyDone
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
              : isReady
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300'
                : 'bg-ui-100 text-ui-600'
          }`}
        >
          <span>
            {isMoneyDone
              ? 'The budget is covered'
              : isReady
                ? `${figure(Math.abs(gap))} ${gap > 0 ? 'short' : 'extra'}`
                : 'Covered so far'}
          </span>
          <span>
            {figure(given)}
            {isBudgetDone && ` of ${figure(total)}`}
          </span>
        </p>
        {onChoosePeople && (
          <button
            type="button"
            onClick={onChoosePeople}
            className="mt-2 flex items-center gap-1.5 py-1 text-xs font-semibold text-accent-text"
          >
            <Users className="h-3.5 w-3.5" /> Add or Remove People
          </button>
        )}
      </Step>
      <div className="border-t border-ui-200 p-4">
        <button
          type="submit"
          disabled={!isReady || busy}
          className={`min-h-12 w-full rounded-xl px-3 py-2 text-[15px] font-extrabold transition active:scale-[0.99] ${
            isReady ? 'bg-accent text-accent-ink disabled:opacity-50' : 'bg-ui-200 text-ui-500'
          }`}
        >
          {busy ? 'Saving...' : 'Save and Send Everyone Their Part'}
        </button>
        <p className="mt-2 text-center text-xs text-ui-500">
          Bills can be added any time after this.
        </p>
      </div>
    </form>
  );
}
