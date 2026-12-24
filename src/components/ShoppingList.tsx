'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';

interface ShoppingItem {
  id: string;
  text: string;
}

interface ShoppingListProps {
  ui: {
    name: string;
    btnPrimary: string;
    btnIcon: string;
    chip: string;
    focusBorder: string;
    activeBgSoft: string;
    activeBorderSoft: string;
  };
  suggestions: string[];
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Saves the shop as one entry. Resolves to an error message, or null. */
  onCheckout: (items: string, amount: number) => Promise<string | null>;
}

const REFRESH_MS = 10000;
// Kept on the device so the list and ticks survive a shop with no signal.
const LIST_KEY = 'homekart_shop_list';
const TICKED_KEY = 'homekart_shop_ticked';
const REMOVED_KEY = 'homekart_shop_removed';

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

export default function ShoppingList({ ui, suggestions, apiFetch, onCheckout }: ShoppingListProps) {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [ticked, setTicked] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [total, setTotal] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const show = useCallback((next: ShoppingItem[]) => {
    const removed = new Set(load<string>(REMOVED_KEY));
    const visible = next.filter((item) => !removed.has(item.id));
    store(LIST_KEY, visible);
    setItems(visible);
  }, []);

  const send = useCallback(
    (method: 'POST' | 'DELETE', body: object) =>
      apiFetch('/api/shopping', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    [apiFetch]
  );

  /** Sends removals made while offline, then loads the latest list. */
  const refresh = useCallback(async () => {
    try {
      const removed = load<string>(REMOVED_KEY);
      const res =
        removed.length > 0
          ? await send('DELETE', { ids: removed })
          : await apiFetch('/api/shopping', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (removed.length > 0) {
        store(REMOVED_KEY, load<string>(REMOVED_KEY).filter((id) => !removed.includes(id)));
      }
      show(json.items);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [apiFetch, send, show]);

  useEffect(() => {
    setItems(load<ShoppingItem>(LIST_KEY));
    setTicked(load<string>(TICKED_KEY));
    refresh();
    const retry = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const interval = setInterval(retry, REFRESH_MS);
    document.addEventListener('visibilitychange', retry);
    window.addEventListener('online', retry);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', retry);
      window.removeEventListener('online', retry);
    };
  }, [refresh]);

  const add = async (texts: string[]): Promise<boolean> => {
    if (texts.length === 0 || busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await send('POST', { items: texts });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not add that.');
        return false;
      }
      show(json.items);
      return true;
    } catch {
      setError('No connection, so that was not added.');
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const texts = text
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (await add(texts)) setText('');
  };

  const setTicks = (next: string[]) => {
    store(TICKED_KEY, next);
    setTicked(next);
  };

  const remove = (ids: string[]) => {
    store(REMOVED_KEY, [...load<string>(REMOVED_KEY), ...ids]);
    setTicks(ticked.filter((id) => !ids.includes(id)));
    show(items);
    refresh();
  };

  const tickedItems = items.filter((item) => ticked.includes(item.id));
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
    setTotal('');
    remove(tickedItems.map((item) => item.id));
  };

  const known = new Set(items.map((item) => item.text.toLowerCase()));
  const chips = suggestions.filter((s) => !known.has(s.toLowerCase()));

  return (
    <main className="w-full flex-1 px-3 pt-3 text-slate-900">
      <form onSubmit={handleAdd} className="flex gap-1.5 mb-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add to buy, e.g. milk, eggs"
          aria-label="Add to shopping list"
          className={`min-w-0 flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-base placeholder:text-slate-400 focus:outline-none ${ui.focusBorder}`}
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label="Add to list"
          className={`shrink-0 ${ui.btnIcon} px-3.5 rounded-lg active:scale-95 transition`}
        >
          <Plus className="w-5 h-5" />
        </button>
      </form>

      {chips.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={busy}
              onClick={() => add([chip])}
              className={`shrink-0 ${ui.chip} text-xs font-medium px-2.5 py-1 rounded-full active:scale-95 transition`}
            >
              + {chip}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mb-2 text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}
      {offline && (
        <p className="mb-2 text-xs text-slate-500">
          Offline. You can still tick things off.
        </p>
      )}

      {items.length === 0 ? (
        <div className="text-center py-14 px-4 bg-white rounded-xl border border-dashed border-slate-300">
          <p className="text-sm font-medium text-slate-600">Nothing to buy</p>
          <p className="text-xs text-slate-400 mt-1">
            Adam and Amee share this list. Tick things off as you shop.
          </p>
        </div>
      ) : (
        <ul className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden">
          {items.map((item) => {
            const isTicked = ticked.includes(item.id);
            return (
              <li key={item.id} className="flex items-center">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isTicked}
                  onClick={() =>
                    setTicks(
                      isTicked ? ticked.filter((id) => id !== item.id) : [...ticked, item.id]
                    )
                  }
                  className="min-w-0 flex-1 flex items-center gap-2.5 px-3 py-2 text-left"
                >
                  <span
                    className={`shrink-0 w-5 h-5 rounded-md border flex items-center justify-center ${
                      isTicked ? `${ui.btnPrimary} border-transparent` : 'border-slate-300'
                    }`}
                  >
                    {isTicked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span
                    className={`min-w-0 break-words text-sm leading-5 ${
                      isTicked ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  >
                    {item.text}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => remove([item.id])}
                  aria-label={`Remove ${item.text}`}
                  className="shrink-0 px-3 py-2.5 text-slate-400 hover:text-rose-600"
                >
                  <X className="w-3.5 h-3.5" />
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
          <p className="text-xs font-semibold text-slate-700 mb-2">
            {tickedItems.length} ticked. What did it cost?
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
              className={`min-w-0 flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-base focus:outline-none ${ui.focusBorder}`}
            />
            <button
              type="submit"
              disabled={busy || !(amount > 0)}
              className={`shrink-0 ${ui.btnPrimary} disabled:opacity-50 px-3.5 rounded-lg text-xs font-semibold`}
            >
              Add to {ui.name}&apos;s list
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
