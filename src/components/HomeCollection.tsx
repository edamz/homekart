'use client';

import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { fieldClass } from '@/components/SignIn';
import type { Carry, HomeShare, LastMonth, PersonColor } from '@/lib/people-types';
import { NAME_PILLS } from '@/lib/themes';

const round = (value: number) => Math.round(value * 100) / 100;
const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const saveButton =
  'flex-1 py-2 px-3 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold';

const payButton =
  'h-8 px-3 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition active:scale-95 disabled:opacity-50';

export type ChangePlan = (body: Record<string, unknown>) => Promise<boolean>;

/** Sets what one person may spend. */
export function GiveForm({
  name,
  amount,
  busy,
  onSave,
  onCancel,
}: {
  name: string;
  amount: number;
  busy: boolean;
  onSave: (amount: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(amount > 0 ? String(amount) : '');
  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value);
      }}
    >
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        autoFocus
        aria-label={`Budget for ${name}`}
        placeholder="e.g. 2500"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={fieldClass}
      />
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={saveButton}>
          Save budget
        </button>
        <button type="button" onClick={onCancel} className={smallButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The name in its owner's colour. */
function NameAndAmount({ share, color }: { share: HomeShare; color: PersonColor | null }) {
  return (
    <>
      <span
        className={`min-w-0 truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
          color ? NAME_PILLS[color] : 'bg-ui-100 text-ui-700'
        }`}
      >
        {share.name}
      </span>
      {share.amount > 0 && (
        <span className="shrink-0 text-sm font-bold text-ui-900 tabular-nums">
          {share.amount.toLocaleString()}
        </span>
      )}
    </>
  );
}

/** What the month before left or overspent, and whether it counts in this month. */
function Leftover({
  carry,
  lastMonth,
  formatMonth,
  canEdit,
  busy,
  onChange,
}: Pick<
  HomeCollectionProps,
  'carry' | 'lastMonth' | 'formatMonth' | 'canEdit' | 'busy' | 'onChange'
>) {
  const amount = carry?.amount ?? lastMonth?.left ?? 0;
  const from = carry?.from ?? lastMonth?.month;
  if (!from || (!carry && amount === 0)) return null;
  const month = formatMonth(from).split(' ')[0];
  // An entry added or a share paid late changes how that month came out.
  const isOld = carry !== null && lastMonth !== null && lastMonth.left !== carry.amount;
  const over = amount < 0;
  return (
    <div
      role="group"
      aria-label={`From ${month}`}
      className="mt-2 rounded-lg bg-ui-100 px-3 py-2 text-xs text-ui-600"
    >
      <div className="flex items-center justify-between gap-2">
        <span>
          {over ? 'Overspent in' : 'Left from'} {month}{' '}
          <strong
            className={`text-sm tabular-nums ${
              over ? 'text-rose-700 dark:text-rose-300' : 'text-ui-900'
            }`}
          >
            {Math.abs(amount).toLocaleString()}
          </strong>
        </span>
        {canEdit ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={carry !== null}
            aria-label={over ? `Take off what ${month} overspent` : `Add what ${month} left`}
            title={carry ? 'Undo' : undefined}
            disabled={busy}
            onClick={() => onChange({ action: 'carry', on: carry === null })}
            className={`${payButton} ${
              carry
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {carry && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
            {over ? (carry ? 'Taken off' : 'Take off') : carry ? 'Added' : 'Add'}
          </button>
        ) : (
          <span className="font-semibold">
            {carry ? (over ? 'Taken off' : 'Added') : 'Not counted'}
          </span>
        )}
      </div>
      {isOld && (
        <div className="mt-1 flex items-center justify-between gap-2">
          <span>
            {month} changed since:{' '}
            {`${Math.abs(lastMonth.left).toLocaleString()} ${lastMonth.left < 0 ? 'overspent' : 'left'}`}
          </span>
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChange({ action: 'carry', on: true })}
              className="shrink-0 py-1 font-semibold underline underline-offset-2 disabled:opacity-50"
            >
              Update
            </button>
          )}
        </div>
      )}
      {lastMonth !== null && lastMonth.uncollected > 0 && (
        <p className="mt-1 text-[11px]">
          Without {lastMonth.uncollected.toLocaleString()} not marked paid in {month}.
        </p>
      )}
    </div>
  );
}

interface HomeCollectionProps {
  /** Each person's colour. A person's own share has their id. */
  people: Array<{ id: string; color: PersonColor }>;
  shares: HomeShare[];
  /** Everyone's spending amounts added up. */
  given: number;
  /** What this month's bills cost. They are paid from what is left after giving out. */
  billsTotal: number;
  /** Set when these amounts come from an earlier month. */
  carriedFrom: string | null;
  /** What was brought over from the month before. */
  carry: Carry | null;
  /** How the month before came out, when that is known. */
  lastMonth: LastMonth | null;
  formatMonth: (monthKey: string) => string;
  canEdit: boolean;
  busy: boolean;
  onChange: ChangePlan;
}

/** The money each share puts in this month, marked once it is paid. */
export default function HomeCollection({
  people,
  shares,
  given,
  billsTotal,
  carriedFrom,
  carry,
  lastMonth,
  formatMonth,
  canEdit,
  busy,
  onChange,
}: HomeCollectionProps) {
  const [form, setForm] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  const expected = round(shares.reduce((sum, share) => sum + share.amount, 0));
  const paid = round(shares.reduce((sum, share) => sum + (share.paid ? share.amount : 0), 0));
  const leftForBills = round(expected + (carry?.amount ?? 0) - given);

  // Shares that aren't a person, such as a family, get the colours nobody has yet.
  const taken = new Set(people.map((person) => person.color));
  const spare = (Object.keys(NAME_PILLS) as PersonColor[]).filter((color) => !taken.has(color));
  const others = shares.filter((share) => !people.some((person) => person.id === share.id));
  const colorOf = (share: HomeShare) =>
    people.find((person) => person.id === share.id)?.color ?? spare[others.indexOf(share)] ?? null;

  const openForm = (share: HomeShare | null) => {
    setForm(share?.id ?? 'new');
    setName(share?.name ?? '');
    setAmount(share && share.amount > 0 ? String(share.amount) : '');
    setConfirmRemove(false);
  };

  const editForm = (id: string | null) => (
    <form
      className="py-2 space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onChange({ action: 'share', ...(id ? { id } : {}), name, amount })) {
          setForm(null);
        }
      }}
    >
      <div className="flex gap-2">
        <input
          type="text"
          aria-label="Who pays"
          placeholder="Who pays"
          maxLength={30}
          autoComplete="off"
          autoFocus={!id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`min-w-0 ${fieldClass}`}
        />
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          aria-label="Amount to pay"
          placeholder="Amount"
          autoFocus={Boolean(id)}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={`!w-32 shrink-0 ${fieldClass}`}
        />
      </div>
      {confirmRemove && (
        <p className="text-xs text-ui-700">
          Remove this share from this month on? Earlier months keep it.
        </p>
      )}
      <div className="flex gap-2">
        {confirmRemove ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (await onChange({ action: 'remove_share', id })) setForm(null);
              }}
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
            <button type="submit" disabled={busy || !name.trim()} className={saveButton}>
              Save share
            </button>
            {id && (
              <button type="button" onClick={() => setConfirmRemove(true)} className={smallButton}>
                Remove
              </button>
            )}
            <button type="button" onClick={() => setForm(null)} className={smallButton}>
              Cancel
            </button>
          </>
        )}
      </div>
    </form>
  );

  return (
    <section aria-label="Collection" className="bg-ui-0 rounded-xl border border-ui-200 shadow-sm">
      <div className="px-4 pt-3.5 pb-4 border-b border-ui-100">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-ui-700">Collected</h2>
          <span className="text-sm text-ui-500 tabular-nums">
            <strong className="text-lg font-extrabold text-ui-900">{paid.toLocaleString()}</strong>{' '}
            / {expected.toLocaleString()}
          </span>
        </div>
        <div className="mt-1.5 h-2 rounded-full bg-ui-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${expected > 0 ? Math.min(100, (paid / expected) * 100) : 0}%` }}
          />
        </div>
        {carriedFrom && (
          <p className="mt-1.5 text-[11px] text-ui-500">
            Same amounts as {carriedFrom}. Nobody is marked paid yet.
          </p>
        )}
      </div>

      <div className="px-4 pt-1.5 pb-3.5">
        <ul className="divide-y divide-ui-100">
          {shares.map((share) => (
            <li key={share.id}>
              <div className="flex items-center gap-3 py-1">
                {canEdit ? (
                  <button
                    type="button"
                    aria-label={`Change ${share.name}'s share`}
                    aria-expanded={form === share.id}
                    disabled={busy}
                    onClick={() => (form === share.id ? setForm(null) : openForm(share))}
                    className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2 text-left"
                  >
                    <NameAndAmount share={share} color={colorOf(share)} />
                  </button>
                ) : (
                  <div className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2">
                    <NameAndAmount share={share} color={colorOf(share)} />
                  </div>
                )}
                {!canEdit ? (
                  <span
                    className={`w-[5.5rem] shrink-0 text-right text-xs font-semibold ${
                      share.paid ? 'text-emerald-700 dark:text-emerald-400' : 'text-ui-500'
                    }`}
                  >
                    {share.paid ? 'Paid' : share.amount > 0 ? 'Not paid yet' : 'No amount yet'}
                  </span>
                ) : (
                  <span className="w-[5.5rem] shrink-0 flex justify-end">
                    {share.amount > 0 ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={share.paid}
                        aria-label={`${share.name} paid`}
                        title={share.paid ? 'Undo' : undefined}
                        disabled={busy}
                        onClick={() =>
                          onChange({ action: 'paid', id: share.id, paid: !share.paid })
                        }
                        className={`${payButton} ${
                          share.paid
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {share.paid && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        {share.paid ? 'Paid' : 'Mark paid'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Set ${share.name}'s amount`}
                        disabled={busy}
                        onClick={() => openForm(share)}
                        className={`${payButton} bg-ui-100 text-ui-600 hover:text-ui-800`}
                      >
                        Set amount
                      </button>
                    )}
                  </span>
                )}
              </div>
              {form === share.id && editForm(share.id)}
            </li>
          ))}
        </ul>

        {canEdit &&
          (form === 'new' ? (
            editForm(null)
          ) : (
            <div className="mt-1 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => openForm(null)}
                className="py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add a share
              </button>
              {shares.length > 0 && (
                <span className="text-[11px] text-ui-500">Tap a name to change it</span>
              )}
            </div>
          ))}

        <Leftover
          carry={carry}
          lastMonth={lastMonth}
          formatMonth={formatMonth}
          canEdit={canEdit}
          busy={busy}
          onChange={onChange}
        />

        {expected > 0 && (
          <p className="mt-2 pt-3 border-t border-ui-100 flex items-center justify-between gap-2 text-xs text-ui-600 tabular-nums">
            <span>
              Given out <strong className="text-ui-900">{given.toLocaleString()}</strong>
            </span>
            <span
              className={
                leftForBills < billsTotal || leftForBills < 0
                  ? 'rounded-md px-2 py-1 bg-rose-100 dark:bg-rose-900/50 font-semibold text-rose-700 dark:text-rose-300'
                  : ''
              }
            >
              {leftForBills < 0
                ? `${Math.abs(leftForBills).toLocaleString()} more than you collect`
                : leftForBills < billsTotal
                  ? `${round(billsTotal - leftForBills).toLocaleString()} short for bills`
                  : `${leftForBills.toLocaleString()} left for bills`}
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
