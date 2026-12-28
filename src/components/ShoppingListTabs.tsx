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

interface Look {
  btnPrimary: string;
  focusBorder: string;
}

/** Asks for the name of a list. */
function ListNameForm({
  name: old = '',
  ui,
  busy,
  onSave,
  onClose,
}: {
  /** Set when a list is renamed. */
  name?: string;
  ui: Look;
  busy: boolean;
  /** Resolves to whether it was saved. */
  onSave: (name: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [name, setName] = useState(old);
  const inputRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    inputRef.current?.focus();
  }, []);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onSave(name.trim())) onClose();
      }}
      className="mt-1 flex items-center gap-1.5"
    >
      <input
        ref={inputRef}
        type="text"
        maxLength={30}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        placeholder="e.g. Friday meal list"
        aria-label="List name"
        className={`min-w-0 flex-1 bg-ui-0 border border-ui-200 rounded-lg px-3 py-1.5 text-base text-ui-900 placeholder:text-ui-400 focus:outline-none ${ui.focusBorder}`}
      />
      <button
        type="button"
        onClick={() => onClose()}
        className="shrink-0 px-2 py-2 text-xs font-semibold text-ui-600"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={busy || !name.trim()}
        className={`shrink-0 ${ui.btnPrimary} disabled:opacity-50 px-3 py-2 rounded-lg text-xs font-semibold`}
      >
        {old ? 'Rename' : 'Create'}
      </button>
    </form>
  );
}

export interface ListActionsProps {
  list: ShoppingListInfo;
  ui: Look;
  envKey: string;
  /** The main list is always there, so it can't be deleted. */
  isMain: boolean;
  /** How many items are on it. */
  count: number;
  busy: boolean;
  onSave: (name: string) => Promise<boolean>;
  onToggle: (what: 'keep' | 'shared') => void;
  onDelete: () => Promise<boolean>;
}

/** Renames, reuses, shares or deletes one list. */
export function ListActions({
  list,
  ui,
  envKey,
  isMain,
  count,
  busy,
  onSave,
  onToggle,
  onDelete,
}: ListActionsProps) {
  const [doing, setDoing] = useState<'rename' | 'delete' | null>(null);
  if (doing === 'rename') {
    return (
      <ListNameForm
        name={list.name}
        ui={ui}
        busy={busy}
        onSave={onSave}
        onClose={() => setDoing(null)}
      />
    );
  }
  if (doing === 'delete') {
    return (
      <div className="mt-1 flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/60 rounded-lg">
        <span className="min-w-0 flex-1 break-words text-sm leading-5 text-ui-800">
          Delete {list.name}
          {count > 0 && ` and its ${count} ${count === 1 ? 'item' : 'items'}`}
          {list.shared && ' for both of you'}?
        </span>
        <button
          type="button"
          onClick={() => setDoing(null)}
          className="shrink-0 px-2 py-2 text-xs font-semibold text-ui-600"
        >
          Keep
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (await onDelete()) setDoing(null);
          }}
          className="shrink-0 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
        >
          Delete
        </button>
      </div>
    );
  }
  if (list.id === HOME_TO_BUY) {
    return (
      <p className="px-2 py-1 text-xs text-ui-500">Everyone in the home budget sees this list.</p>
    );
  }
  return (
    <div className="flex flex-wrap gap-1 text-xs font-medium text-ui-500 pc:-mx-1.5 pc:gap-0">
      <button
        type="button"
        aria-pressed={list.keep === true}
        disabled={busy}
        onClick={() => onToggle('keep')}
        aria-label={list.keep ? 'Reusing list' : 'Reuse list'}
        className={`px-2 py-1 flex items-center gap-1 rounded ${
          list.keep ? 'bg-ui-200 text-ui-800 font-semibold' : ''
        }`}
      >
        <Repeat className="w-3 h-3" />
        {list.keep ? 'Reusing' : 'Reuse'}
      </button>
      {!isMain && list.owner === envKey && partnerOf(envKey) && (
        <button
          type="button"
          aria-pressed={list.shared === true}
          disabled={busy}
          onClick={() => onToggle('shared')}
          aria-label={list.shared ? 'Shared list' : 'Share list'}
          className={`px-2 py-1 flex items-center gap-1 rounded ${
            list.shared ? 'bg-ui-200 text-ui-800 font-semibold' : ''
          }`}
        >
          <Users className="w-3 h-3" />
          {list.shared ? 'Shared' : 'Share'}
        </button>
      )}
      {list.owner && list.owner !== envKey && (
        <span className="px-2 py-1 flex items-center gap-1">
          <Users className="w-3 h-3" />
          From {list.owner === 'mine' ? 'Adam' : 'Amee'}
        </span>
      )}
      <button
        type="button"
        // On screen before the tap ends, or iPhones won't open the keyboard.
        onClick={() => flushSync(() => setDoing('rename'))}
        aria-label="Rename list"
        className="ml-auto px-2 py-1 flex items-center gap-1"
      >
        <Pencil className="w-3 h-3" />
        Rename
      </button>
      {!isMain && (
        <button
          type="button"
          onClick={() => setDoing('delete')}
          aria-label="Delete list"
          className="px-2 py-1 flex items-center gap-1"
        >
          <Trash2 className="w-3 h-3" />
          Delete
        </button>
      )}
    </div>
  );
}

/** On a PC, the place after the last list, to make another. */
export function NewListColumn({
  ui,
  busy,
  onSave,
  children,
}: {
  ui: Look;
  busy: boolean;
  onSave: (name: string) => Promise<boolean>;
  /** What went wrong, if anything did. */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-24 items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ui-300 text-sm font-semibold text-ui-600 hover:border-ui-400 hover:text-ui-800"
      >
        <Plus className="w-4 h-4" />
        New List
      </button>
    );
  }
  return (
    <section
      aria-label="New List"
      className="rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm"
    >
      <h2 className="mb-2 text-sm font-bold text-ui-900">New List</h2>
      {children}
      <ListNameForm ui={ui} busy={busy} onSave={onSave} onClose={() => setOpen(false)} />
    </section>
  );
}

/** On a phone, one list at a time. */
export default function ShoppingListTabs({
  ui,
  lists,
  current,
  counts,
  canEdit,
  busy,
  onSelect,
  onMake,
  actions,
}: {
  ui: Look;
  lists: ShoppingListInfo[];
  current: ShoppingListInfo;
  counts: Record<string, number>;
  canEdit: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  /** Makes a list. Resolves to whether it was saved. */
  onMake: (name: string) => Promise<boolean>;
  /** What can be done with the open list. */
  actions: ListActionsProps;
}) {
  const [making, setMaking] = useState(false);
  if (!canEdit && lists.length < 2) return null;

  return (
    <div className="mb-2">
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
        role="group"
        aria-label="Buy lists"
      >
        {lists.map((list) => (
          <button
            key={list.id}
            type="button"
            aria-pressed={list.id === current.id}
            onClick={() => {
              setMaking(false);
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
            // On screen before the tap ends, or iPhones won't open the keyboard.
            onClick={() => flushSync(() => setMaking(true))}
            className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-dashed border-ui-300 text-ui-600 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            New List
          </button>
        )}
      </div>

      {making ? (
        <ListNameForm ui={ui} busy={busy} onSave={onMake} onClose={() => setMaking(false)} />
      ) : (
        (canEdit || current.id === HOME_TO_BUY) && <ListActions key={current.id} {...actions} />
      )}
    </div>
  );
}
