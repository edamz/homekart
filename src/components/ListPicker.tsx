'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, X } from 'lucide-react';
import { postPeople } from '@/components/PeopleModal';
import { fieldClass } from '@/components/SignIn';
import { DOTS } from '@/lib/themes';
import type { EnvKey, Me, OpenList } from '@/lib/people-types';

/** A budget someone else shared says whose it is. */
export function listLabel(list: OpenList): string {
  return list.budget_of && !list.own ? `${list.name} (${list.budget_of})` : list.name;
}

interface ListPickerProps {
  me: Me;
  lists: OpenList[];
  envKey: EnvKey;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onOpen: (id: EnvKey) => void;
  /** Reloads the lists, then opens the one named, if any. */
  onChanged: (openId?: EnvKey) => Promise<void>;
  onClose: () => void;
}

const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';

/** Choosing a list, and making and changing separate budgets. */
export default function ListPicker({
  me,
  lists,
  envKey,
  apiFetch,
  onOpen,
  onChanged,
  onClose,
}: ListPickerProps) {
  const [form, setForm] = useState<'new' | EnvKey | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removed, setRemoved] = useState<Array<{ id: string; name: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadRemoved = useCallback(async () => {
    try {
      const res = await apiFetch('/api/people', { cache: 'no-store' });
      if (res.ok) setRemoved((await res.json()).removed_budgets ?? []);
    } catch {
      // Only the "Bring back" buttons need this.
    }
  }, [apiFetch]);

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

  const errorText = error && (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {error}
    </p>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <div
        role="dialog"
        aria-label="Lists"
        className="bg-ui-0 w-full max-w-md rounded-2xl p-4 shadow-2xl space-y-3 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ui-900">Open a list</h2>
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
                  aria-current={list.id === envKey}
                  onClick={() => onOpen(list.id)}
                  className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-3 text-left"
                >
                  <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${DOTS[list.color]}`} />
                  <span className="truncate text-sm font-semibold text-ui-900">
                    {listLabel(list)}
                  </span>
                  {list.id === envKey && <Check className="shrink-0 w-4 h-4 text-ui-500" />}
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
                          Save name
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemove(true)}
                          className={smallButton}
                        >
                          Remove budget
                        </button>
                      </>
                    )}
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>

        {me.can_record &&
          removed.map((budget) => (
            <div key={budget.id} className="flex items-center justify-between gap-2 px-3">
              <span className="truncate text-xs text-ui-500">{budget.name} (removed)</span>
              <button
                type="button"
                disabled={busy}
                aria-label={`Bring back ${budget.name}`}
                onClick={() => change({ action: 'update_budget', id: budget.id, removed: false })}
                className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-300 underline underline-offset-2"
              >
                Bring back
              </button>
            </div>
          ))}

        {me.can_create_budgets &&
          (form === 'new' ? (
            <form
              className="space-y-3 rounded-xl border border-ui-200 p-3"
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
                Monthly amount (optional)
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
                {busy ? 'Creating...' : 'Create budget'}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => openForm('new')}
              className="w-full py-2.5 px-3 rounded-xl border border-ui-300 text-sm font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              New separate budget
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
