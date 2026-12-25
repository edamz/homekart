'use client';

import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { fieldClass } from '@/components/SignIn';
import type { HomeShare } from '@/lib/people-types';

const round = (value: number) => Math.round(value * 100) / 100;
const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const saveButton =
  'flex-1 py-2 px-3 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold';

const payButton =
  'w-20 shrink-0 h-8 rounded-full text-xs font-semibold flex items-center gap-1 transition active:scale-95 disabled:opacity-50';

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

interface HomeCollectionProps {
  shares: HomeShare[];
  /** Everyone's spending amounts added up. */
  given: number;
  /** What this month's bills cost. They are paid from what is left after giving out. */
  billsTotal: number;
  /** Set when these amounts come from an earlier month. */
  carriedFrom: string | null;
  canEdit: boolean;
  busy: boolean;
  onChange: ChangePlan;
}

/** The money each share puts in this month, marked once it is paid. */
export default function HomeCollection({
  shares,
  given,
  billsTotal,
  carriedFrom,
  canEdit,
  busy,
  onChange,
}: HomeCollectionProps) {
  const [form, setForm] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [editing, setEditing] = useState(false);

  const expected = round(shares.reduce((sum, share) => sum + share.amount, 0));
  const paid = round(
    shares.reduce((sum, share) => sum + (share.paid ? share.amount : 0), 0)
  );
  const leftForBills = round(expected - given);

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
    <section
      aria-label="Collection"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">Collected</h2>
        {canEdit && (
          <button
            type="button"
            aria-label={editing ? 'Done changing shares' : 'Edit shares'}
            disabled={busy}
            onClick={() => {
              setEditing(!editing);
              setForm(null);
            }}
            className="-my-2 -mr-2 p-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
          >
            {editing ? 'Done' : 'Edit'}
          </button>
        )}
      </div>
      <p className="mt-1 text-sm text-ui-500 tabular-nums">
        <strong className="text-2xl font-extrabold text-ui-900">{paid.toLocaleString()}</strong> of{' '}
        {expected.toLocaleString()}
      </p>
      <div className="mt-1.5 h-1.5 rounded-full bg-ui-100 overflow-hidden">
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

      <ul className="mt-3 space-y-1">
        {shares.map((share) => (
          <li key={share.id}>
            <div className="flex items-center gap-3 min-h-11">
              <div className="flex-1 min-w-0">
                <span className="block truncate text-sm font-medium text-ui-900">{share.name}</span>
                <span className="block text-xs text-ui-500 tabular-nums">
                  {share.amount > 0 ? share.amount.toLocaleString() : 'No amount yet'}
                </span>
              </div>
              {editing ? (
                <button
                  type="button"
                  aria-label={`Change ${share.name}'s share`}
                  aria-expanded={form === share.id}
                  disabled={busy}
                  onClick={() => (form === share.id ? setForm(null) : openForm(share))}
                  className={`${payButton} justify-end text-ui-500 hover:text-ui-700`}
                >
                  Change
                </button>
              ) : !canEdit ? (
                <span
                  className={`w-20 shrink-0 text-right text-xs font-semibold ${
                    share.paid ? 'text-emerald-700 dark:text-emerald-400' : 'text-ui-500'
                  }`}
                >
                  {share.paid ? 'Paid' : share.amount > 0 ? 'Not paid yet' : ''}
                </span>
              ) : share.amount > 0 ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={share.paid}
                  aria-label={`${share.name} paid`}
                  title={share.paid ? 'Undo' : undefined}
                  disabled={busy}
                  onClick={() => onChange({ action: 'paid', id: share.id, paid: !share.paid })}
                  className={`${payButton} ${
                    share.paid
                      ? 'justify-end text-emerald-700 dark:text-emerald-400'
                      : 'justify-center bg-emerald-600 text-white'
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
                  className={`${payButton} justify-end whitespace-nowrap text-ui-500 hover:text-ui-700`}
                >
                  Set amount
                </button>
              )}
            </div>
            {form === share.id && editForm(share.id)}
          </li>
        ))}
      </ul>

      {editing &&
        (form === 'new' ? (
          editForm(null)
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => openForm(null)}
            className="mt-2 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add a share
          </button>
        ))}

      {expected > 0 && (
        <p className="mt-3 pt-3 border-t border-ui-100 flex justify-between gap-2 text-xs text-ui-600 tabular-nums">
          <span>
            Given out <strong className="text-ui-900">{given.toLocaleString()}</strong>
          </span>
          <span
            className={
              leftForBills < billsTotal || leftForBills < 0
                ? 'font-semibold text-rose-600 dark:text-rose-400'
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
    </section>
  );
}
