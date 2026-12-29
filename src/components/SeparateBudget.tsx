import { figure } from '@/lib/money';
import React, { useState } from 'react';

interface SeparateBudgetProps {
  name: string;
  /** Who made it, when that is someone else. */
  owner: string | null;
  monthLabel: string;
  /** 0 when none is set. */
  budget: number;
  spent: number;
  /** What can still be spent each day, this month only. */
  pacing: string | null;
  loading: boolean;
  canEdit: boolean;
  ui: { bar: string; btnPrimary: string; focusBorder: string; activeText: string };
  /** Resolves to what went wrong, if anything did. */
  onSave: (amount: number) => Promise<string | null>;
}

/** The Budget tab of a separate budget, which has nothing to do with the home budget. */
export default function SeparateBudget({
  name,
  owner,
  monthLabel,
  budget,
  spent,
  pacing,
  loading,
  canEdit,
  ui,
  onSave,
}: SeparateBudgetProps) {
  /** What is typed, or null while the form is closed. */
  const [value, setValue] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) return <p className="py-8 text-center text-sm text-ui-500">Loading...</p>;

  const left = budget - spent;
  const share = budget > 0 ? Math.min(100, Math.max(0, (spent / budget) * 100)) : 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) {
      setError('Enter an amount.');
      return;
    }
    setSaving(true);
    const problem = await onSave(amount);
    setError(problem);
    if (!problem) setValue(null);
    setSaving(false);
  };

  return (
    <section
      aria-label={`${name} Budget`}
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <h2 className="text-sm font-bold text-ui-900 break-words">{name} Budget</h2>
      <p className="text-xs text-ui-500">
        {owner && `Made by ${owner}. `}Separate from the home budget.
      </p>

      <div className="mt-3 flex items-end justify-between gap-3 tabular-nums">
        <div>
          <p className="text-xs text-ui-600">Spent in {monthLabel}</p>
          <p className="text-2xl font-extrabold text-ui-900">{figure(spent)}</p>
        </div>
        {budget > 0 && (
          <div className="text-right">
            <p className="text-xs text-ui-600">{left < 0 ? 'Over' : 'Left'}</p>
            <p
              className={`text-2xl font-extrabold ${
                left < 0
                  ? 'text-rose-600 dark:text-rose-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {figure(Math.abs(left))}
            </p>
          </div>
        )}
      </div>
      {budget > 0 && (
        <>
          <div className="mt-2 h-2 rounded-full bg-ui-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                share >= 100 ? 'bg-rose-500' : share >= 80 ? 'bg-amber-400' : ui.bar
              }`}
              style={{ width: `${share}%` }}
            />
          </div>
          <p className="mt-1.5 flex justify-between gap-3 text-xs text-ui-600 tabular-nums">
            <span>
              of <strong className="text-ui-900">{figure(budget)}</strong> each month
            </span>
            {left > 0 && pacing && <span>{pacing}</span>}
          </p>
        </>
      )}

      {canEdit &&
        (value === null ? (
          <button
            type="button"
            onClick={() => setValue(budget > 0 ? String(budget) : '')}
            className={`mt-2 -mb-1 py-1.5 text-xs font-semibold ${ui.activeText}`}
          >
            {budget > 0 ? 'Change Budget' : 'Set a Budget'}
          </button>
        ) : (
          <form onSubmit={save} className="mt-3">
            <label className="block text-xs font-semibold text-ui-600">
              Monthly Budget
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="e.g. 1500"
                className={`mt-1 w-full border border-ui-300 bg-ui-0 rounded-xl p-2.5 text-base font-normal text-ui-900 focus:outline-none ${ui.focusBorder}`}
              />
            </label>
            <p className="mt-1 text-[11px] text-ui-500">Used every month. 0 removes it.</p>
            {error && (
              <p
                role="alert"
                className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-300"
              >
                {error}
              </p>
            )}
            <div className="mt-2 flex gap-2">
              <button
                type="submit"
                disabled={saving || value.trim() === ''}
                className={`flex-1 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-50 ${ui.btnPrimary}`}
              >
                {saving ? 'Saving...' : 'Save Budget'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setValue(null);
                  setError(null);
                }}
                className="flex-1 py-2.5 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50"
              >
                Cancel
              </button>
            </div>
          </form>
        ))}
    </section>
  );
}
