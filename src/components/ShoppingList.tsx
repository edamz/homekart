'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useWide } from '@/lib/use-wide';
import ShoppingAddSheet from '@/components/ShoppingAddSheet';
import { HOME_TO_BUY } from '@/lib/people-types';
import { HEARTBEAT_MS, revealRow } from '@/lib/reveal';
import { plainItemName } from '@/lib/usual';
import ShoppingListTabs, { type ShoppingListInfo } from '@/components/ShoppingListTabs';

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
    name: string;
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
// Kept on the device so the list and ticks survive a shop with no signal.
const storageKeys = (envKey: string) => ({
  items: `homekart_shop_items_${envKey}`,
  lists: `homekart_shop_lists_${envKey}`,
  selected: `homekart_shop_selected_${envKey}`,
  /** Ticks not yet sent, as [id, ticked]. */
  pendingTicks: `homekart_shop_pending_ticks_${envKey}`,
  /** Where ticks were kept when they stayed on one device. */
  oldTicks: `homekart_shop_ticked_${envKey}`,
  removed: `homekart_shop_removed_${envKey}`,
  /** Removed or unticked because they were bought, still to be sent. */
  bought: `homekart_shop_bought_${envKey}`,
  /** Finished lists still to be deleted on the server. */
  finished: `homekart_shop_finished_${envKey}`,
  /** When each list became fully ticked, as [id, time]. */
  tickedAt: `homekart_shop_ticked_at_${envKey}`,
});

const addedDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'Indian/Maldives',
});

function load<T>(key: string): T[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function store(key: string, value: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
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
  const [total, setTotal] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  /** Items already shown, or null before the first load. */
  const seenRef = useRef<Set<string> | null>(null);
  /** Items that just arrived from either phone, which beat like a heart. */
  const [arrived, setArrived] = useState<string[]>([]);
  const addedHereRef = useRef(false);
  const [usual, setUsual] = useState<{ name: string; days: number }[]>([]);

  const current = lists.find((list) => list.id === selected) ?? lists[0] ?? MAIN;
  const items = allItems.filter((item) => item.list === current.id);
  const ticked = useMemo(() => {
    const pending = new Map(pendingTicks);
    return allItems.filter((item) => pending.get(item.id) ?? item.ticked).map((item) => item.id);
  }, [allItems, pendingTicks]);

  const isHome = current.id === HOME_TO_BUY;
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

  const refreshMs = current.shared ? SHARED_REFRESH_MS : REFRESH_MS;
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

  // A total typed for one list must not carry over to another.
  useEffect(() => setTotal(''), [current.id]);

  const select = (id: string) => {
    store(keys.selected, [id]);
    setSelected(id);
    setError(null);
    setEditing(null);
    setRemovingId(null);
  };

  /** Sends a change that needs a connection. Resolves to whether it was saved. */
  const change = async (
    method: 'POST' | 'PATCH' | 'DELETE',
    body: object,
    offlineMessage: string,
    path = ''
  ): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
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

  const add = async (texts: string[]): Promise<boolean> => {
    if (texts.length === 0) return false;
    addedHereRef.current = true;
    const saved = await change(
      'POST',
      { items: texts, list: current.id },
      'No connection, so that was not added.'
    );
    if (!saved) addedHereRef.current = false;
    return saved;
  };

  const moveTo = async (listId: string) => {
    if (!editing) return;
    const { id, text } = editing;
    const moved = await change(
      'PATCH',
      { id, text: text.trim() || items.find((item) => item.id === id)?.text, move_to: listId },
      'No connection, so that was not moved.'
    );
    if (!moved) return;
    // It arrives unticked, as it is still to buy there.
    storePendingTicks(load<[string, boolean]>(keys.pendingTicks).filter(([other]) => other !== id));
    setEditing(null);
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
    const saved = items.find((item) => item.id === editing.id);
    if (
      saved?.text === editing.text.trim() ||
      (await change('PATCH', editing, 'No connection, so that was not changed.'))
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
        now - (since.get(list.id) ?? now) > FINISHED_MS && !(list.id === current.id && total)
    );
    if (due) finish(due.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, allItems, lists, ticked]);

  // On the Home list everyone pays for what they ticked themselves.
  const tickedItems = items.filter((item) => ticked.includes(item.id) && !gotBy(item));
  const amount = parseFloat(total);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current || tickedItems.length === 0 || !(amount > 0)) return;
    busyRef.current = true;
    setBusy(true);
    const message = await onCheckout(tickedItems.map((item) => item.text).join(', '), amount);
    busyRef.current = false;
    setBusy(false);
    setError(message);
    if (message) return;
    loadUsual();
    setTotal('');
    if (!isHome && (current.keep || isFinished(current.id))) finish(current.id);
    else {
      markBought(tickedItems.map((item) => item.id));
      remove(tickedItems.map((item) => item.id));
    }
  };

  const counts: Record<string, number> = {};
  for (const item of allItems) counts[item.list] = (counts[item.list] ?? 0) + 1;

  const known = new Set(items.map((item) => item.text.toLowerCase()));
  const onAnyList = new Set(allItems.map((item) => plainItemName(item.text).toLowerCase()));
  const due = usual.filter(({ name }) => !onAnyList.has(name.toLowerCase()));

  /** On a PC the add box stays beside the list. */
  const hasPanel = wide && canAdd;
  const addSheet = (
    <ShoppingAddSheet
      key={hasPanel ? current.id : undefined}
      panel={hasPanel}
      title={
        isHome
          ? 'the Home list'
          : `${current.name === MAIN.name ? 'Buy List' : current.name} (${ui.name})`
      }
      ui={ui}
      known={known}
      suggestions={suggestions}
      error={showAdd ? error : null}
      busy={busy}
      onAdd={add}
      onClose={() => {
        setError(null);
        setShowAdd(false);
      }}
    />
  );

  return (
    <main
      className={`w-full flex-1 px-3 pt-3 text-ui-900 ${
        hasPanel ? 'pc:grid pc:grid-cols-[minmax(0,1fr)_20rem] pc:items-start pc:gap-4' : ''
      }`}
    >
      <div className="min-w-0">
      <ShoppingListTabs
        ui={ui}
        envKey={envKey}
        lists={lists}
        current={current}
        isMain={current.id === MAIN.id}
        counts={counts}
        canEdit={canAdd}
        busy={busy}
        onSelect={select}
        onSave={(name, id) =>
          change('POST', { name, id }, 'No connection, so the list was not saved.', '/lists')
        }
        onToggleKeep={() =>
          change(
            'POST',
            { id: current.id, name: current.name, keep: !current.keep },
            'No connection, so that was not changed.',
            '/lists'
          )
        }
        onToggleShared={() =>
          change(
            'POST',
            { id: current.id, name: current.name, shared: !current.shared },
            'No connection, so that was not changed.',
            '/lists'
          )
        }
        onDelete={(id) =>
          change('DELETE', { id }, 'No connection, so the list was not deleted.', '/lists')
        }
      />

      {error && !showAdd && (
        <p role="alert" className="mb-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
      {offline && (
        <p className="mb-2 text-xs text-ui-500">
          Offline. You can still tick things off.
        </p>
      )}

      {items.length === 0 ? (
        <div className="text-center py-14 px-4 bg-ui-0 rounded-xl border border-dashed border-ui-300">
          <p className="text-sm font-medium text-ui-600">Nothing to Buy</p>
          <p className="text-xs text-ui-400 mt-1">
            {hasPanel
              ? 'Type in the add box to add items.'
              : canAdd
                ? 'Tap the + button below to add items.' : `${current.name} is empty.`}
          </p>
        </div>
      ) : (
        <ul className="bg-ui-0 rounded-xl border border-ui-200 divide-y divide-ui-100 shadow-sm overflow-hidden">
          {items.map((item) => {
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
                        .filter((list) => list.id !== current.id)
                        .map((list) => (
                          <button
                            key={list.id}
                            type="button"
                            disabled={busy}
                            onClick={() => moveTo(list.id)}
                            aria-label={`Move to ${list.name}`}
                            className={`${ui.chip} disabled:opacity-50 text-xs font-medium px-2.5 py-1.5 rounded-full`}
                          >
                            {list.name}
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
                    Remove {item.text}?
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
                    Remove
                  </button>
                </li>
              );
            }
            return (
              <li
                key={item.id}
                id={`buy-${item.id}`}
                className={`flex items-start pr-1.5 ${
                  !showAdd && arrived.includes(item.id) ? 'heartbeat [--beat:251_191_36]' : ''
                }`}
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
                {!Number.isNaN(Date.parse(item.added)) && (
                  <span className="shrink-0 h-6 my-1.5 flex items-center">
                    <span
                      title="Date Added"
                      className="px-1.5 py-0.5 rounded bg-ui-100 text-[10px] font-semibold text-ui-500 leading-none"
                    >
                      {addedDate.format(new Date(item.added))}
                    </span>
                  </span>
                )}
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
                  onClick={() => {
                    setEditing(null);
                    setRemovingId(item.id);
                  }}
                  aria-label={`Remove ${item.text}`}
                  className="shrink-0 px-2.5 py-[11px] text-ui-400 hover:text-rose-600 dark:hover:text-rose-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {tickedItems.length > 0 && (
        <form
          onSubmit={handleCheckout}
          className={`mt-3 p-3 rounded-xl border ${ui.activeBgSoft} ${ui.activeBorderSoft}`}
        >
          <p className="text-xs font-semibold text-ui-700 mb-2">
            {!isHome && isFinished(current.id)
              ? 'All done. What did it cost?'
              : `${tickedItems.length} ticked${isHome ? ' by you' : ''}. What did it cost?`}
          </p>
          <div className="flex gap-1.5">
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              placeholder="Total"
              aria-label="Total paid"
              className={`min-w-0 flex-1 bg-ui-0 border border-ui-200 rounded-lg px-3 py-1.5 text-base focus:outline-none ${ui.focusBorder}`}
            />
            <button
              type="submit"
              disabled={busy || !(amount > 0)}
              className={`shrink-0 ${ui.btnPrimary} disabled:opacity-50 px-3.5 rounded-lg text-xs font-semibold`}
            >
              Add to {ui.name}&apos;s List
            </button>
          </div>
          {isHome && (
            <p className="mt-2 text-xs text-ui-600">
              What you ticked leaves the list once you add the total. What others ticked stays for
              them.
            </p>
          )}
          {!isHome && isFinished(current.id) && (
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ui-600">
              <span>
                {current.keep
                  ? 'The list is unticked to use again once you add the total, or after 12 hours.'
                  : current.id === MAIN.id
                  ? 'The list is emptied once you add the total, or after 12 hours.'
                  : `The list is deleted${current.shared ? ' for both of you' : ''} once you add the total, or after 12 hours.`}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setTotal('');
                  finish(current.id);
                }}
                className="shrink-0 px-2 py-2 font-semibold text-rose-600 dark:text-rose-300"
              >
                {current.keep
                  ? 'Untick All'
                  : current.id === MAIN.id
                    ? 'Empty Without a Total'
                    : 'Delete Without a Total'}
              </button>
            </div>
          )}
        </form>
      )}

      {canAdd && due.length > 0 && (
        <section className={`mt-4 ${hasPanel ? '' : 'pr-16'}`}>
          <h2 className="text-xs font-bold text-ui-600 mb-1.5">Usually Buy by Now</h2>
          <div className="flex flex-wrap gap-1.5">
            {due.map(({ name, days }) => (
              <button
                key={name}
                type="button"
                disabled={busy}
                onClick={() => add([name])}
                title={`About every ${days} days`}
                className={`${ui.chip} disabled:opacity-50 text-xs font-medium px-2.5 py-1.5 rounded-full active:scale-95 transition`}
              >
                + {name}
              </button>
            ))}
          </div>
        </section>
      )}

      </div>
      {hasPanel && <aside className="sticky top-3">{addSheet}</aside>}
      {canAdd && !hasPanel && (
        <button
          type="button"
          onClick={() =>
            // On screen before the tap ends, or iPhones won't open the keyboard.
            flushSync(() => {
              setError(null);
              setShowAdd(true);
            })
          }
          aria-label="Add to buy"
          className={`fixed bottom-5 right-5 sm:right-[max(1.25rem,calc(50vw-14.75rem))] pc:right-5 z-30 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center active:scale-95 transition ${ui.btnPrimary}`}
        >
          <Plus className="w-7 h-7" />
        </button>
      )}
      {!hasPanel && showAdd && addSheet}
    </main>
  );
}
