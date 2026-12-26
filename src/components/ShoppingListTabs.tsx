'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Pencil, Plus, Repeat, Trash2, Users } from 'lucide-react';
import { HOME_TO_BUY, partnerOf } from '@/lib/people-types';

export interface ShoppingListInfo {
  id: string;
  name: string;
  /** Unticked when finished, to use again. */
  keep?: boolean;
  /** Shown to both people. */
  shared?: boolean;
  owner?: string;
}

interface ShoppingListTabsProps {
  ui: { btnPrimary: string; focusBorder: string };
  envKey: string;
  lists: ShoppingListInfo[];
  current: ShoppingListInfo;
  /** The main list is always there, so it can't be deleted. */
  isMain: boolean;
  counts: Record<string, number>;
  canEdit: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  /** Makes a list, or renames the one given. Resolves to whether it was saved. */
  onSave: (name: string, id?: string) => Promise<boolean>;
  onToggleKeep: () => void;
  onToggleShared: () => void;
  onDelete: (id: string) => Promise<boolean>;
}

export default function ShoppingListTabs({
  ui,
  envKey,
  lists,
  current,
  isMain,
  counts,
  canEdit,
  busy,
  onSelect,
  onSave,
  onToggleKeep,
  onToggleShared,
  onDelete,
}: ShoppingListTabsProps) {
  const [form, setForm] = useState<{ id?: string; name: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const formOpen = form !== null;

  useLayoutEffect(() => {
    if (formOpen) inputRef.current?.focus();
  }, [formOpen]);

  const openForm = (next: { id?: string; name: string }) =>
    // On screen before the tap ends, or iPhones won't open the keyboard.
    flushSync(() => {
      setDeletingId(null);
      setForm(next);
    });
  const count = counts[current.id] ?? 0;

  if (!canEdit && lists.length < 2) return null;

  return (
    <div className="mb-2">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Buy lists">
        {lists.map((list) => (
          <button
            key={list.id}
            type="button"
            aria-pressed={list.id === current.id}
            onClick={() => {
              setForm(null);
              setDeletingId(null);
              onSelect(list.id);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              list.id === current.id
                ? `${ui.btnPrimary} border-transparent`
                : 'bg-ui-0 border-ui-200 text-ui-600'
            }`}
          >
            {list.shared && (
              <>
                <Users className="inline w-3 h-3 mr-1 -mt-0.5" aria-hidden />
                <span className="sr-only">Shared </span>
              </>
            )}
            {list.keep && <Repeat className="inline w-3 h-3 mr-1 -mt-0.5" aria-hidden />}
            {list.name}
            {counts[list.id] > 0 && ` (${counts[list.id]})`}
          </button>
        ))}
        {canEdit && (
          <button
            type="button"
            onClick={() => openForm({ name: '' })}
            className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-dashed border-ui-300 text-ui-600 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            New List
          </button>
        )}
      </div>

      {form ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onSave(form.name.trim(), form.id)) setForm(null);
          }}
          className="mt-1 flex items-center gap-1.5"
        >
          <input
            ref={inputRef}
            type="text"
            maxLength={30}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setForm(null);
            }}
            placeholder="e.g. Friday meal list"
            aria-label="List name"
            className={`min-w-0 flex-1 bg-ui-0 border border-ui-200 rounded-lg px-3 py-1.5 text-base text-ui-900 placeholder:text-ui-400 focus:outline-none ${ui.focusBorder}`}
          />
          <button
            type="button"
            onClick={() => setForm(null)}
            className="shrink-0 px-2 py-2 text-xs font-semibold text-ui-600"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !form.name.trim()}
            className={`shrink-0 ${ui.btnPrimary} disabled:opacity-50 px-3 py-2 rounded-lg text-xs font-semibold`}
          >
            {form.id ? 'Rename' : 'Create'}
          </button>
        </form>
      ) : deletingId === current.id ? (
        <div className="mt-1 flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/60 rounded-lg">
          <span className="min-w-0 flex-1 break-words text-sm leading-5 text-ui-800">
            Delete {current.name}
            {count > 0 && ` and its ${count} ${count === 1 ? 'item' : 'items'}`}
            {current.shared && ' for both of you'}?
          </span>
          <button
            type="button"
            onClick={() => setDeletingId(null)}
            className="shrink-0 px-2 py-2 text-xs font-semibold text-ui-600"
          >
            Keep
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (await onDelete(current.id)) setDeletingId(null);
            }}
            className="shrink-0 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
          >
            Delete
          </button>
        </div>
      ) : current.id === HOME_TO_BUY ? (
        <p className="px-2 py-1 text-xs text-ui-500">
          Everyone in the home budget sees this list.
        </p>
      ) : (
        canEdit && (
          <div className="flex gap-1 text-xs font-medium text-ui-500">
            <button
              type="button"
              aria-pressed={current.keep === true}
              disabled={busy}
              onClick={onToggleKeep}
              aria-label={current.keep ? 'Reusing list' : 'Reuse list'}
              className={`px-2 py-1 flex items-center gap-1 rounded ${
                current.keep ? 'bg-ui-200 text-ui-800 font-semibold' : ''
              }`}
            >
              <Repeat className="w-3 h-3" />
              {current.keep ? 'Reusing' : 'Reuse'}
            </button>
            {!isMain && current.owner === envKey && partnerOf(envKey) && (
              <button
                type="button"
                aria-pressed={current.shared === true}
                disabled={busy}
                onClick={onToggleShared}
                aria-label={current.shared ? 'Shared list' : 'Share list'}
                className={`px-2 py-1 flex items-center gap-1 rounded ${
                  current.shared ? 'bg-ui-200 text-ui-800 font-semibold' : ''
                }`}
              >
                <Users className="w-3 h-3" />
                {current.shared ? 'Shared' : 'Share'}
              </button>
            )}
            {current.owner && current.owner !== envKey && (
              <span className="px-2 py-1 flex items-center gap-1">
                <Users className="w-3 h-3" />
                From {current.owner === 'mine' ? 'Adam' : 'Amee'}
              </span>
            )}
            <button
              type="button"
              onClick={() => openForm({ id: current.id, name: current.name })}
              aria-label="Rename list"
              className="ml-auto px-2 py-1 flex items-center gap-1"
            >
              <Pencil className="w-3 h-3" />
              Rename
            </button>
            {!isMain && (
              <button
                type="button"
                onClick={() => setDeletingId(current.id)}
                aria-label="Delete list"
                className="px-2 py-1 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                Delete
              </button>
            )}
          </div>
        )
      )}
    </div>
  );
}
