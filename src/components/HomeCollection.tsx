'use client';

import React, { useState } from 'react';
import { Check, Pencil, Plus } from 'lucide-react';
import { fieldClass } from '@/components/SignIn';
import type { HomeShare } from '@/lib/people-types';

const round = (value: number) => Math.round(value * 100) / 100;
const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const saveButton =
  'flex-1 py-2 px-3 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold';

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

/** The money each share puts in this month, ticked once it is paid. */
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
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">Collected</h2>
        <span className="text-sm text-ui-500 tabular-nums">
          <strong className="text-lg font-extrabold text-ui-900">{paid.toLocaleString()}</strong> of{' '}
          {expected.toLocaleString()}
        </span>
      </div>
      {carriedFrom && (
        <p className="text-[11px] text-ui-500">
          Same amounts as {carriedFrom}. Nothing is ticked yet.
        </p>
      )}

      <ul className="mt-1.5 divide-y divide-ui-100">
        {shares.map((share) => (
          <li key={share.id}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={share.paid}
                aria-label={`${share.name} paid`}
                disabled={!canEdit || busy || share.amount <= 0}
                onClick={() => onChange({ action: 'paid', id: share.id, paid: !share.paid })}
                className="flex-1 min-w-0 flex items-center gap-2.5 py-2.5 text-left"
              >
                <span
                  className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    share.paid ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-ui-300'
                  }`}
                >
                  {share.paid && <Check className="w-3 h-3" strokeWidth={3} />}
                </span>
                <span className="flex-1 min-w-0 truncate text-sm text-ui-800">{share.name}</span>
                <span className="text-right">
                  <span className="block text-sm font-bold text-ui-900 tabular-nums">
                    {share.amount > 0 ? share.amount.toLocaleString() : '–'}
                  </span>
                  <span
                    className={`block text-[11px] ${
                      share.paid ? 'text-emerald-700 dark:text-emerald-400' : 'text-ui-500'
                    }`}
                  >
                    {share.paid ? 'Paid in' : share.amount > 0 ? 'Not paid yet' : 'No amount yet'}
                  </span>
                </span>
              </button>
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Change ${share.name}'s share`}
                  disabled={busy}
                  onClick={() => (form === share.id ? setForm(null) : openForm(share))}
                  className="shrink-0 -mr-2 p-2.5 text-ui-400 hover:text-ui-600"
                >
                  <Pencil className="w-4 h-4" />
                </button>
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
          <button
            type="button"
            disabled={busy}
            onClick={() => openForm(null)}
            className="mt-1 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add a share
          </button>
        ))}

      {expected > 0 && (
        <p className="mt-2 pt-2 border-t border-ui-100 flex justify-between gap-2 text-xs text-ui-600 tabular-nums">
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
