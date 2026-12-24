'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, ClipboardPaste, Pencil, Plus, X } from 'lucide-react';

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

/** Splits a pasted list into items, dropping bullets, numbering, checkboxes and repeats. */
function parsePastedList(text: string): string[] {
  const seen = new Set<string>();
  return text
    .replace(/(\d),(?=\d)/g, '$1\u0000') // Keep the comma in amounts such as 1,5 kg.
    .split(/[\r\n,;]+/)
    .map((part) =>
      part
        .replace(/\u0000/g, ',')
        .trim()
        .replace(/^(?:[-*•‣◦·–—]+\s*|\d+[.)]\s+)?(?:\[[ xX]?\]\s*|[☐☑☒✓✔✅]\uFE0F?\s*)?/, '')
        .trim()
        .slice(0, 80)
    )
    .filter((item) => {
      const key = item.toLowerCase();
      if (!item || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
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
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState<string | null>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  const show = useCallback((next: ShoppingItem[]) => {
    const removed = new Set(load<string>(REMOVED_KEY));
    const visible = next.filter((item) => !removed.has(item.id));
    store(LIST_KEY, visible);
    setItems(visible);
  }, []);

  const send = useCallback(
    (method: 'POST' | 'PATCH' | 'DELETE', body: object) =>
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

  /** Sends a change that needs a connection. Resolves to whether it was saved. */
  const change = async (
    method: 'POST' | 'PATCH',
    body: object,
    offlineMessage: string
  ): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await send(method, body);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not save that.');
        return false;
      }
      show(json.items);
      return true;
    } catch {
      setError(offlineMessage);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const add = async (texts: string[]): Promise<boolean> =>
    texts.length > 0 &&
    change('POST', { items: texts }, 'No connection, so that was not added.');

  const openPaste = (initial: string) => {
    flushSync(() => {
      setError(null);
      setPasteText(initial);
    });
    pasteRef.current?.focus();
  };

  const startEdit = (item: ShoppingItem) => {
    // Focus during the tap, or iPhones won't open the keyboard.
    flushSync(() => {
      setError(null);
      setRemovingId(null);
      setEditing({ id: item.id, text: item.text });
    });
    editInputRef.current?.focus();
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.text.trim()) return;
    const current = items.find((item) => item.id === editing.id);
    if (
      current?.text === editing.text.trim() ||
      (await change('PATCH', editing, 'No connection, so that was not changed.'))
    ) {
      setEditing(null);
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
  const pasted = parsePastedList(pasteText ?? '');
  const newPasted = pasted.filter((item) => !known.has(item.toLowerCase()));
  const chips = suggestions.filter((s) => !known.has(s.toLowerCase()));

  return (
    <main className="w-full flex-1 px-3 pt-3 text-slate-900">
      <form onSubmit={handleAdd} className="flex gap-1.5 mb-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // This field holds one line, so a longer list goes to the paste box.
            const clip = e.clipboardData.getData('text');
            if (!/\S[\r\n]+\s*\S/.test(clip)) return;
            e.preventDefault();
            openPaste(clip);
          }}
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
        <button
          type="button"
          onClick={() => (pasteText === null ? openPaste('') : setPasteText(null))}
          aria-label="Paste a list"
          aria-expanded={pasteText !== null}
          className="shrink-0 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 active:scale-95 transition"
        >
          <ClipboardPaste className="w-4 h-4" />
        </button>
      </form>

      {pasteText !== null && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await add(newPasted)) setPasteText(null);
          }}
          className="mb-2 p-3 bg-white rounded-xl border border-slate-200 shadow-sm"
        >
          <textarea
            ref={pasteRef}
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'Paste a list from Notes or WhatsApp\nMilk\nEggs\nRice 5kg'}
            aria-label="List to paste"
            className={`w-full border border-slate-200 rounded-lg px-3 py-2 text-base placeholder:text-slate-400 focus:outline-none ${ui.focusBorder}`}
          />
          {pasted.length > 0 && (
            <p className="mt-1 text-xs text-slate-600 break-words max-h-24 overflow-y-auto">
              {newPasted.length > 0 && (
                <>
                  <span className="font-semibold">Will add:</span> {newPasted.join(' · ')}
                </>
              )}
              {pasted.length > newPasted.length && (
                <span className="block text-slate-500">
                  {pasted.length - newPasted.length} already on the list
                </span>
              )}
            </p>
          )}
          <div className="flex justify-end gap-1.5 mt-2">
            <button
              type="button"
              onClick={() => setPasteText(null)}
              className="px-3 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || newPasted.length === 0}
              className={`${ui.btnPrimary} disabled:opacity-50 px-3.5 py-2 rounded-lg text-xs font-semibold`}
            >
              {newPasted.length === 0
                ? 'Add items'
                : `Add ${newPasted.length} ${newPasted.length === 1 ? 'item' : 'items'}`}
            </button>
          </div>
        </form>
      )}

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
            if (editing?.id === item.id) {
              return (
                <li key={item.id}>
                  <form onSubmit={handleEdit} className="flex items-center gap-1.5 px-2 py-1.5">
                    <input
                      ref={editInputRef}
                      type="text"
                      maxLength={80}
                      value={editing.text}
                      onChange={(e) => setEditing({ id: item.id, text: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditing(null);
                      }}
                      aria-label={`Edit ${item.text}`}
                      className={`min-w-0 flex-1 bg-white border border-slate-200 rounded-lg px-2 py-1 text-base focus:outline-none ${ui.focusBorder}`}
                    />
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="shrink-0 px-2 py-2 text-xs font-semibold text-slate-600"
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
                </li>
              );
            }
            if (removingId === item.id) {
              return (
                <li key={item.id} className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50">
                  <span className="min-w-0 flex-1 break-words text-sm leading-5 text-slate-800">
                    Remove {item.text}?
                  </span>
                  <button
                    type="button"
                    onClick={() => setRemovingId(null)}
                    className="shrink-0 px-2 py-2 text-xs font-semibold text-slate-600"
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
                  onClick={() => startEdit(item)}
                  aria-label={`Edit ${item.text}`}
                  className="shrink-0 px-2.5 py-2.5 text-slate-400 hover:text-slate-700"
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
