'use client';

import AmountInput from '@/components/AmountInput';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useWide } from '@/lib/use-wide';
import { AddButton } from '@/components/SpendingParts';
import SwipeRow, { SwipeHint, useRowButtons } from '@/components/SwipeRow';
import ShoppingAddSheet from '@/components/ShoppingAddSheet';
import { HOME_TO_BUY } from '@/lib/people-types';
import { formatDate } from '@/lib/dates';
import { HEARTBEAT_MS, revealRow } from '@/lib/reveal';
import { load, storageKeys, store } from '@/lib/shop-storage';
import { getMaldivesDateKey } from '@/lib/supabase';
import { plainItemName } from '@/lib/usual';
import ShoppingListTabs, {
  ListActions,
  NewListColumn,
  type ShoppingListInfo,
} from '@/components/ShoppingListTabs';

interface ShoppingItem {
  id: string;
  text: string;
  list: string;
  added: string;
  ticked?: boolean;
  /** On the Home list, who else ticked it. */
  got_by?: string;
}

interface ShoppingListProps {
  /** Whose list. Give the component a matching `key`, so switching starts afresh. */
  envKey: string;
  ui: {
    /** Where a total is added. */
    name: string;
    /** Whose To Buy it is, when it isn't their own. */
    owner: string | null;
    activeText: string;
    btnPrimary: string;
    btnIcon: string;
    chip: string;
    focusBorder: string;
    activeBgSoft: string;
    activeBorderSoft: string;
  };
  suggestions: string[];
  /** False on the offline screen, where new items can't be sent. */
  canAdd?: boolean;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Saves the shop as one entry. Resolves to an error message, or null. */
  onCheckout: (items: string, amount: number) => Promise<string | null>;
}

const MAIN: ShoppingListInfo = { id: 'main', name: 'Main' };
const REFRESH_MS = 10000;
/** While a shared list is open, so two people can shop from it together. */
const SHARED_REFRESH_MS = 4000;
/** How long a fully ticked list waits for its total before it goes by itself. */
const FINISHED_MS = 12 * 60 * 60 * 1000;

/** Items under the day they were added, the days in the order of their first item. */
function byDayAdded(items: ShoppingItem[]): Array<[day: string, items: ShoppingItem[]]> {
  const days = new Map<string, ShoppingItem[]>();
  for (const item of items) {
    const day = Number.isNaN(Date.parse(item.added))
      ? ''
      : getMaldivesDateKey(new Date(item.added));
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return [...days];
}

function dayName(day: string): string {
  if (!day) return 'No Date';
  if (day === getMaldivesDateKey()) return 'Today';
  const yesterday = getMaldivesDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
  return day === yesterday ? 'Yesterday' : formatDate(day);
}

/** Makes a list the open one the next time To Buy is shown. */
export function selectShoppingList(envKey: string, listId: string) {
  store(storageKeys(envKey).selected, [listId]);
}

export default function ShoppingList({
  envKey,
  ui,
  suggestions,
  canAdd = true,
  apiFetch,
  onCheckout,
}: ShoppingListProps) {
  const keys = useMemo(() => storageKeys(envKey), [envKey]);
  const [allItems, setAllItems] = useState<ShoppingItem[]>([]);
  const [lists, setLists] = useState<ShoppingListInfo[]>([MAIN]);
  const [selected, setSelected] = useState(MAIN.id);
  const [ready, setReady] = useState(false);
  const [pendingTicks, setPendingTicks] = useState<Array<[string, boolean]>>([]);
  const refreshingRef = useRef(false);
  const refreshAgainRef = useRef(false);
  const [showAdd, setShowAdd] = useState(false);
  const wide = useWide();
  /** What each list cost, as it is typed. */
  const [totals, setTotals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The list the error is about, or 'new' for one being made. */
  const [errorOn, setErrorOn] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const buttons = useRowButtons();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  /** Items already shown, or null before the first load. */
  const seenRef = useRef<Set<string> | null>(null);
  /** Items that just arrived from either phone, which beat like a heart. */
  const [arrived, setArrived] = useState<string[]>([]);
  const addedHereRef = useRef(false);
  const [usual, setUsual] = useState<{ name: string; days: number }[]>([]);

  const current = lists.find((list) => list.id === selected) ?? lists[0] ?? MAIN;
  const itemsOn = (listId: string) => allItems.filter((item) => item.list === listId);
  const ticked = useMemo(() => {
    const pending = new Map(pendingTicks);
    return allItems.filter((item) => pending.get(item.id) ?? item.ticked).map((item) => item.id);
  }, [allItems, pendingTicks]);

  /** Who else already got an item, unless it was just ticked here. */
  const gotBy = (item: ShoppingItem) =>
    pendingTicks.some(([id]) => id === item.id) ? undefined : item.got_by;

  const show = useCallback(
    (next: { items: ShoppingItem[]; lists?: ShoppingListInfo[] }) => {
      const removed = new Set(load<string>(keys.removed));
      const visible = next.items.filter((item) => !removed.has(item.id));
      store(keys.items, visible);
      setAllItems(visible);
      const seen = seenRef.current;
      const fresh = seen ? visible.filter((item) => !seen.has(item.id)).map((item) => item.id) : [];
      seenRef.current = new Set([...(seen ?? []), ...visible.map((item) => item.id)]);
      if (fresh.length > 0) setArrived((ids) => [...ids, ...fresh]);
      if (next.lists) {
        const finished = new Set(load<string>(keys.finished));
        const open = next.lists.filter(
          (list) => !finished.has(list.id) || visible.some((item) => item.list === list.id)
        );
        store(keys.lists, open);
        setLists(open);
      }
    },
    [keys]
  );

  const send = useCallback(
    (method: 'POST' | 'PATCH' | 'DELETE', body: object, path = '') =>
      apiFetch(`/api/shopping${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, env_key: envKey }),
      }),
    [apiFetch, envKey]
  );

  const storePendingTicks = useCallback(
    (next: Array<[string, boolean]>) => {
      store(keys.pendingTicks, next);
      setPendingTicks(next);
    },
    [keys]
  );

  /** Sends ticks and removals not yet sent, then loads the latest list. */
  const sync = useCallback(async () => {
    try {
      const removed = load<string>(keys.removed);
      const bought = load<string>(keys.bought);
      // Read together with the removals: a list finished after this point still has
      // items on the server, so it must wait for the next refresh.
      const finished = load<string>(keys.finished);
      const ticks = load<[string, boolean]>(keys.pendingTicks);
      if (ticks.length > 0) {
        const tickRes = await send('PATCH', { ticks, bought: bought.filter((id) => !removed.includes(id)) });
        if (!tickRes.ok) return;
        const state = await tickRes.json();
        // Keep any item ticked again since, which goes with the next refresh.
        const sent = new Map(ticks);
        storePendingTicks(
          load<[string, boolean]>(keys.pendingTicks).filter(([id, on]) => sent.get(id) !== on)
        );
        show(state);
      }
      const res =
        removed.length > 0
          ? await send('DELETE', { ids: removed, bought })
          : await apiFetch(`/api/shopping?env=${envKey}`, { cache: 'no-store' });
      if (!res.ok) return;
      let json = await res.json();
      if (bought.length > 0) {
        store(keys.bought, load<string>(keys.bought).filter((id) => !bought.includes(id)));
      }
      if (removed.length > 0) {
        store(keys.removed, load<string>(keys.removed).filter((id) => !removed.includes(id)));
      }
      for (const id of finished) {
        // Kept if the other device added something meanwhile.
        const listRes = await send('DELETE', { id, if_empty: true }, '/lists');
        if (!listRes.ok) break;
        json = await listRes.json();
        store(keys.finished, load<string>(keys.finished).filter((other) => other !== id));
      }
      show(json);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [apiFetch, envKey, keys, send, show, storePendingTicks]);

  /** One at a time, so a tick and an untick can't arrive in the wrong order. */
  const refresh = useCallback(async () => {
    refreshAgainRef.current = true;
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    while (refreshAgainRef.current) {
      refreshAgainRef.current = false;
      await sync();
    }
    refreshingRef.current = false;
  }, [sync]);

  useEffect(() => {
    const savedItems = load<ShoppingItem>(keys.items);
    setAllItems(savedItems);
    if (savedItems.length > 0) seenRef.current = new Set(savedItems.map((item) => item.id));
    const savedLists = load<ShoppingListInfo>(keys.lists);
    if (savedLists.length > 0) setLists(savedLists);
    setSelected(load<string>(keys.selected)[0] ?? MAIN.id);
    setReady(true);
    const oldTicks = load<string>(keys.oldTicks);
    if (oldTicks.length > 0) {
      store(keys.pendingTicks, [
        ...oldTicks.map((id) => [id, true]),
        ...load<[string, boolean]>(keys.pendingTicks),
      ]);
      store(keys.oldTicks, []);
    }
    setPendingTicks(load<[string, boolean]>(keys.pendingTicks));
    refresh();
  }, [keys, refresh]);

  // Waits for the add box to close, so the beat is seen.
  useEffect(() => {
    if (arrived.length === 0 || showAdd) return;
    if (addedHereRef.current) revealRow(`buy-${arrived[arrived.length - 1]}`);
    addedHereRef.current = false;
    const timer = setTimeout(() => setArrived([]), HEARTBEAT_MS);
    return () => clearTimeout(timer);
  }, [arrived, showAdd]);

  const loadUsual = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/usual?env=${envKey}`, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && Array.isArray(json.usual)) setUsual(json.usual);
    } catch {
      // Only a suggestion, so nothing to report
    }
  }, [apiFetch, envKey]);
  useEffect(() => {
    if (canAdd) loadUsual();
  }, [canAdd, loadUsual]);

  /** On a PC every list is shown, side by side, each with its own add box. */
  const hasColumns = wide && canAdd;
  const refreshMs = (hasColumns ? lists.some((list) => list.shared) : current.shared) ? SHARED_REFRESH_MS : REFRESH_MS;
  useEffect(() => {
    const retry = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const interval = setInterval(retry, refreshMs);
    document.addEventListener('visibilitychange', retry);
    window.addEventListener('online', retry);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', retry);
      window.removeEventListener('online', retry);
    };
  }, [refresh, refreshMs]);

  const select = (id: string) => {
    store(keys.selected, [id]);
    setSelected(id);
    if (!hasColumns) setTotals({});
    setError(null);
    setEditing(null);
    setRemovingId(null);
  };

  /** Sends a change that needs a connection. Resolves to whether it was saved. */
  const change = async (
    method: 'POST' | 'PATCH' | 'DELETE',
    body: object,
    offlineMessage: string,
    path = '',
    /** Where to say what went wrong. */
    listId = current.id
  ): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setErrorOn(listId);
    try {
      const res = await send(method, body, path);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not save that.');
        return false;
      }
      show(json);
      // Open a list that was just made.
      if (json.saved_id) select(json.saved_id);
      return true;
    } catch {
      setError(offlineMessage);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const add = async (texts: string[], listId = current.id): Promise<boolean> => {
    if (texts.length === 0) return false;
    addedHereRef.current = true;
    const saved = await change(
      'POST',
      { items: texts, list: listId },
      'No connection, so that was not added.',
      '',
      listId
    );
    if (!saved) addedHereRef.current = false;
    return saved;
  };

  const moveTo = async (listId: string) => {
    if (!editing) return;
    const { id, text } = editing;
    const moved = await change(
      'PATCH',
      { id, text: text.trim() || allItems.find((item) => item.id === id)?.text, move_to: listId },
      'No connection, so that was not moved.',
      '',
      editing.list
    );
    if (!moved) return;
    // It arrives unticked, as it is still to buy there.
    storePendingTicks(load<[string, boolean]>(keys.pendingTicks).filter(([other]) => other !== id));
    setEditing(null);
  };

  const askToRemove = (item: ShoppingItem) => {
    setEditing(null);
    setRemovingId(item.id);
  };

  const startEdit = (item: ShoppingItem) => {
    // Focus during the tap, or iPhones won't open the keyboard.
    flushSync(() => {
      setError(null);
      setRemovingId(null);
      setEditing({ ...item });
    });
    editInputRef.current?.focus();
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.text.trim()) return;
    const saved = allItems.find((item) => item.id === editing.id);
    if (
      saved?.text === editing.text.trim() ||
      (await change(
        'PATCH',
        editing,
        'No connection, so that was not changed.',
        '',
        editing.list
      ))
    ) {
      setEditing(null);
    }
  };

  const setTicks = (ids: string[], on: boolean) => {
    storePendingTicks([
      ...load<[string, boolean]>(keys.pendingTicks).filter(([id]) => !ids.includes(id)),
      ...ids.map((id): [string, boolean] => [id, on]),
    ]);
    refresh();
  };

  const markBought = (ids: string[]) =>
    store(keys.bought, [...load<string>(keys.bought), ...ids]);

  const remove = (ids: string[]) => {
    store(keys.removed, [...load<string>(keys.removed), ...ids]);
    storePendingTicks(
      load<[string, boolean]>(keys.pendingTicks).filter(([id]) => !ids.includes(id))
    );
    show({ items: allItems, lists });
    refresh();
  };

  const isFinished = (listId: string) => {
    const onList = allItems.filter((item) => item.list === listId);
    return onList.length > 0 && onList.every((item) => ticked.includes(item.id));
  };

  /** Deletes a fully ticked list. The main and Home ones are only emptied, and a kept one unticked. */
  const finish = (listId: string) => {
    markBought(
      allItems
        .filter((item) => item.list === listId && ticked.includes(item.id))
        .map((item) => item.id)
    );
    if (lists.find((list) => list.id === listId)?.keep) {
      setTicks(
        allItems.filter((item) => item.list === listId && ticked.includes(item.id)).map((i) => i.id),
        false
      );
      return;
    }
    if (listId !== MAIN.id && listId !== HOME_TO_BUY) {
      store(keys.finished, [...load<string>(keys.finished), listId]);
    }
    remove(allItems.filter((item) => item.list === listId).map((item) => item.id));
  };

  useEffect(() => {
    if (!ready || busyRef.current) return;
    const since = new Map(load<[string, number]>(keys.tickedAt));
    const now = Date.now();
    const finished = lists.filter((list) => isFinished(list.id));
    store(
      keys.tickedAt,
      finished.map((list) => [list.id, since.get(list.id) ?? now])
    );
    // One at a time: finishing one updates the items and runs this again.
    const due = finished.find(
      (list) =>
        now - (since.get(list.id) ?? now) > FINISHED_MS && !totals[list.id]
    );
    if (due) finish(due.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, allItems, lists, ticked]);

  /** On the Home list everyone pays for what they ticked themselves. */
  const tickedOn = (listId: string) =>
    itemsOn(listId).filter((item) => ticked.includes(item.id) && !gotBy(item));
  const setTotal = (listId: string, value: string) =>
    setTotals((all) => ({ ...all, [listId]: value }));

  const handleCheckout = async (e: React.FormEvent, list: ShoppingListInfo) => {
    e.preventDefault();
    const tickedItems = tickedOn(list.id);
    const amount = parseFloat(totals[list.id] ?? '');
    if (busyRef.current || tickedItems.length === 0 || !(amount > 0)) return;
    busyRef.current = true;
    setBusy(true);
    const message = await onCheckout(tickedItems.map((item) => item.text).join(', '), amount);
    busyRef.current = false;
    setBusy(false);
    setError(message);
    setErrorOn(list.id);
    if (message) return;
    loadUsual();
    setTotal(list.id, '');
    if (list.id !== HOME_TO_BUY && (list.keep || isFinished(list.id))) finish(list.id);
    else {
      markBought(tickedItems.map((item) => item.id));
      remove(tickedItems.map((item) => item.id));
    }
  };

  const counts: Record<string, number> = {};
  for (const item of allItems) counts[item.list] = (counts[item.list] ?? 0) + 1;

  const onAnyList = new Set(allItems.map((item) => plainItemName(item.text).toLowerCase()));
  const due = usual.filter(({ name }) => !onAnyList.has(name.toLowerCase()));

  /** One list: what is on it, and once some is ticked, what it cost. */
  const listBody = (list: ShoppingListInfo) => {
    const items = itemsOn(list.id);
    const isHome = list.id === HOME_TO_BUY;
    const tickedItems = tickedOn(list.id);
    const total = totals[list.id] ?? '';
    const amount = parseFloat(total);
    return (
      <>
      {items.length === 0 ? (
        <div
          className={
            hasColumns
              ? 'py-6 text-center'
              : 'text-center py-14 px-4 bg-ui-0 rounded-xl border border-dashed border-ui-300'
          }
        >
          <p className="text-sm font-medium text-ui-600">Nothing to Buy</p>
          <p className="text-xs text-ui-400 mt-1">
            {hasColumns
              ? 'Type above to add items.'
              : canAdd
                ? 'Tap the + button below to add items.' : `${list.name} is empty.`}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <SwipeHint>Swipe an item left to edit or delete it</SwipeHint>
          {byDayAdded(items).map(([day, its]) => (
            <section key={day}>
              <h3 className="mb-1 px-1.5 text-xs font-bold text-ui-600">{dayName(day)}</h3>
              <ul
                className={`divide-y divide-ui-100 ${
                  hasColumns
                    ? '-mx-2 border-t border-ui-100'
                    : 'bg-ui-0 rounded-xl border border-ui-200 shadow-sm overflow-hidden'
                }`}
              >
                {its.map((item) => {
                  const isTicked = ticked.includes(item.id);
                  if (editing?.id === item.id) {
                    return (
                      <li key={item.id}>
                        <form onSubmit={handleEdit} className="flex items-center gap-1.5 px-2 py-1.5">
                          <input
                            ref={editInputRef}
                            type="text"
                            maxLength={80}
                            value={editing.text}
                            onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditing(null);
                            }}
                            aria-label={`Edit ${item.text}`}
                            className={`min-w-0 flex-1 bg-ui-0 border border-ui-200 rounded-lg px-2 py-1 text-base focus:outline-none ${ui.focusBorder}`}
                          />
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="shrink-0 px-2 py-2 text-xs font-semibold text-ui-600"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={busy || !editing.text.trim()}
                            className={`shrink-0 ${ui.btnPrimary} disabled:opacity-50 px-3 py-2 rounded-lg text-xs font-semibold`}
                          >
                            Save
                          </button>
                        </form>
                        {canAdd && lists.length > 1 && (
                          <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2">
                            <span className="text-xs text-ui-500">Move to</span>
                            {lists
                              .filter((other) => other.id !== list.id)
                              .map((other) => (
                                <button
                                  key={other.id}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => moveTo(other.id)}
                                  aria-label={`Move to ${other.name}`}
                                  className={`${ui.chip} disabled:opacity-50 text-xs font-medium px-2.5 py-1.5 rounded-full`}
                                >
                                  {other.name}
                                </button>
                              ))}
                          </div>
                        )}
                      </li>
                    );
                  }
                  if (removingId === item.id) {
                    return (
                      <li key={item.id} className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/60">
                        <span className="min-w-0 flex-1 break-words text-sm leading-5 text-ui-800">
                          Delete {item.text}?
                        </span>
                        <button
                          type="button"
                          onClick={() => setRemovingId(null)}
                          className="shrink-0 px-2 py-2 text-xs font-semibold text-ui-600"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRemovingId(null);
                            remove([item.id]);
                          }}
                          className="shrink-0 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                        >
                          Delete
                        </button>
                      </li>
                    );
                  }
                  return (
                    <li
                      key={item.id}
                      id={`buy-${item.id}`}
                      className={`relative overflow-hidden ${
                        !showAdd && arrived.includes(item.id) ? 'heartbeat [--beat:251_191_36]' : ''
                      }`}
                    >
                      <SwipeRow
                        name={item.text}
                        enabled={!buttons}
                        onEdit={() => startEdit(item)}
                        onDelete={() => askToRemove(item)}
                        className="flex items-start pr-1.5"
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isTicked}
                          onClick={() =>
                            setTicks([item.id], !isTicked)
                          }
                          className="min-w-0 flex-1 flex items-start gap-2 pl-2.5 py-1.5 text-left"
                        >
                          <span className="w-6 h-6 shrink-0 flex items-center justify-center">
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                                isTicked ? `${ui.btnPrimary} border-transparent` : 'border-ui-300'
                              }`}
                            >
                              {isTicked && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </span>
                          <span
                            className={`min-w-0 py-0.5 break-words text-sm leading-5 ${
                              isTicked ? 'line-through text-ui-400' : 'text-ui-800'
                            }`}
                          >
                            {item.text}
                          </span>
                        </button>
                        {isTicked && gotBy(item) && (
                          <span className="shrink-0 h-6 my-1.5 mr-1.5 flex items-center">
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-[10px] font-semibold text-amber-900 dark:text-amber-200 leading-none">
                              {gotBy(item)} got it
                            </span>
                          </span>
                        )}
                        {buttons && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              aria-label={`Edit ${item.text}`}
                              className="shrink-0 px-2.5 py-[11px] text-ui-400 hover:text-ui-700"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => askToRemove(item)}
                              aria-label={`Delete ${item.text}`}
                              className="shrink-0 px-2.5 py-[11px] text-ui-400 hover:text-rose-600 dark:hover:text-rose-200"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </SwipeRow>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {tickedItems.length > 0 && (
        <form
          onSubmit={(e) => handleCheckout(e, list)}
          className={`mt-3 p-3 rounded-xl border ${ui.activeBgSoft} ${ui.activeBorderSoft}`}
        >
          <p className="text-xs font-semibold text-ui-700 mb-2">
            {!isHome && isFinished(list.id)
              ? 'All done. What did it cost?'
              : `${tickedItems.length} ticked${isHome ? ' by you' : ''}. What did it cost?`}
          </p>
          <div className="flex gap-1.5">
            <AmountInput
              value={total}
              onValue={(text) => setTotal(list.id, text)}
              placeholder="Total"
              aria-label="Total paid"
              className={`min-w-0 flex-1 bg-ui-0 border border-ui-200 rounded-lg px-3 py-1.5 text-base focus:outline-none ${ui.focusBorder}`}
            />
            <button
              type="submit"
              disabled={busy || !(amount > 0)}
              className={`shrink-0 ${ui.btnPrimary} disabled:opacity-50 px-3.5 rounded-lg text-xs font-semibold`}
            >
              Add to {ui.name}
            </button>
          </div>
          {isHome && (
            <p className="mt-2 text-xs text-ui-600">
              What you ticked leaves the list once you add the total. What others ticked stays for
              them.
            </p>
          )}
          {!isHome && isFinished(list.id) && (
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ui-600">
              <span>
                {list.keep
                  ? 'The list is unticked to use again once you add the total, or after 12 hours.'
                  : list.id === MAIN.id
                  ? 'The list is emptied once you add the total, or after 12 hours.'
                  : `The list is deleted${list.shared ? ' for both of you' : ''} once you add the total, or after 12 hours.`}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setTotal(list.id, '');
                  finish(list.id);
                }}
                className="shrink-0 px-2 py-2 font-semibold text-rose-600 dark:text-rose-300"
              >
                {list.keep
                  ? 'Untick All'
                  : list.id === MAIN.id
                    ? 'Empty Without a Total'
                    : 'Delete Without a Total'}
              </button>
            </div>
          )}
        </form>
      )}
      </>
    );
  };
  const addBox = (list: ShoppingListInfo) => (
    <ShoppingAddSheet
      key={list.id}
      column={hasColumns}
      title={
        hasColumns
          ? list.name
          : list.id === HOME_TO_BUY
            ? 'the Home list'
            : `${list.name === MAIN.name ? 'Buy List' : list.name}${ui.owner ? ` (${ui.owner})` : ''}`
      }
      ui={ui}
      known={new Set(itemsOn(list.id).map((item) => item.text.toLowerCase()))}
      suggestions={suggestions}
      error={showAdd ? error : null}
      busy={busy}
      onAdd={(texts) => add(texts, list.id)}
      onClose={() => {
        setError(null);
        setShowAdd(false);
      }}
    />
  );
  const actionsFor = (list: ShoppingListInfo) => ({
    list,
    ui,
    envKey,
    isMain: list.id === MAIN.id,
    count: counts[list.id] ?? 0,
    busy,
    onSave: (name: string) =>
      change(
        'POST',
        { name, id: list.id },
        'No connection, so the list was not saved.',
        '/lists',
        list.id
      ),
    onToggle: (what: 'keep' | 'shared') =>
      change(
        'POST',
        { id: list.id, name: list.name, [what]: !list[what] },
        'No connection, so that was not changed.',
        '/lists',
        list.id
      ),
    onDelete: () =>
      change(
        'DELETE',
        { id: list.id },
        'No connection, so the list was not deleted.',
        '/lists',
        list.id
      ),
  });
  const makeList = (name: string) =>
    change('POST', { name }, 'No connection, so the list was not saved.', '/lists', 'new');
  const errorText = error && !showAdd && (
    <p role="alert" className="mb-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
      {error}
    </p>
  );
  const offlineText = offline && (
    <p className="mb-2 text-xs text-ui-500">Offline. You can still tick things off.</p>
  );
  const dueItems = (listId: string) =>
    canAdd &&
    due.length > 0 && (
      <section className={`mt-4 ${hasColumns ? '' : 'pr-16'}`}>
        <h2 className="text-xs font-bold text-ui-600 mb-1.5">Usually Buy by Now</h2>
        <div className="flex flex-wrap gap-1.5">
          {due.map(({ name, days }) => (
            <button
              key={name}
              type="button"
              disabled={busy}
              onClick={() => add([name], listId)}
              title={`About every ${days} days`}
              className={`${ui.chip} disabled:opacity-50 text-xs font-medium px-2.5 py-1.5 rounded-full active:scale-95 transition`}
            >
              + {name}
            </button>
          ))}
        </div>
      </section>
    );

  if (hasColumns) {
    return (
      <main className="w-full flex-1 px-3 pt-3 text-ui-900">
        {offlineText}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(18.25rem,1fr))] items-start gap-3">
          {lists.map((list) => {
            const left = itemsOn(list.id).filter((item) => !ticked.includes(item.id)).length;
            return (
              <section
                key={list.id}
                aria-label={list.name}
                className="min-w-0 rounded-xl border border-ui-200 bg-ui-0 p-4 shadow-sm"
              >
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="min-w-0 break-words text-sm font-bold text-ui-900">
                    {list.name}
                    {list.shared && ' · Shared'}
                  </h2>
                  <span className="shrink-0 text-xs text-ui-500">{left} left</span>
                </div>
                {addBox(list)}
                <div className="mt-3">
                  {errorOn === list.id && errorText}
                  {listBody(list)}
                </div>
                {list.id === MAIN.id && dueItems(list.id)}
                <div className="mt-2 border-t border-ui-100 pt-2">
                  <ListActions {...actionsFor(list)} />
                </div>
              </section>
            );
          })}
          <NewListColumn ui={ui} busy={busy} onSave={makeList}>
            {errorOn === 'new' && errorText}
          </NewListColumn>
        </div>
      </main>
    );
  }

  return (
    <main className="w-full flex-1 px-3 pt-3 text-ui-900">
      <ShoppingListTabs
        ui={ui}
        lists={lists}
        current={current}
        counts={counts}
        canEdit={canAdd}
        busy={busy}
        onSelect={select}
        onMake={makeList}
        actions={actionsFor(current)}
      />

      {errorText}
      {offlineText}
      {listBody(current)}
      {dueItems(current.id)}

      {canAdd && (
        <AddButton
          ui={ui}
          label="Add to buy"
          onClick={() =>
            // On screen before the tap ends, or iPhones won't open the keyboard.
            flushSync(() => {
              setError(null);
              setShowAdd(true);
            })
          }
        />
      )}
      {showAdd && addBox(current)}
    </main>
  );
}
