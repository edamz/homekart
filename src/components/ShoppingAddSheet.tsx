'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ClipboardPaste, Plus, X } from 'lucide-react';

interface ShoppingAddSheetProps {
  /** The list and whose it is, such as Pharmacy (Adam). */
  title: string;
  ui: {
    btnPrimary: string;
    btnIcon: string;
    chip: string;
    focusBorder: string;
  };
  /** Lower-case names already on the list. */
  known: Set<string>;
  suggestions: string[];
  error: string | null;
  busy: boolean;
  /** Resolves to whether the items were saved. */
  onAdd: (items: string[]) => Promise<boolean>;
  onClose: () => void;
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

export default function ShoppingAddSheet({
  title,
  ui,
  known,
  suggestions,
  error,
  busy,
  onAdd,
  onClose,
}: ShoppingAddSheetProps) {
  const [text, setText] = useState('');
  const [pasteText, setPasteText] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const pasting = pasteText !== null;

  useLayoutEffect(() => {
    (pasting ? pasteRef : inputRef).current?.focus();
  }, [pasting]);

  const typed = text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const pasted = parsePastedList(pasteText ?? '');
  const newPasted = pasted.filter((item) => !known.has(item.toLowerCase()));
  const typedNames = new Set(typed.map((item) => item.toLowerCase()));
  const chips = suggestions.filter(
    (item) => !known.has(item.toLowerCase()) && !typedNames.has(item.toLowerCase())
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await onAdd(pasting ? newPasted : typed)) onClose();
  };
  const closeOnEscape = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };
  const errorText = error && (
    <p role="alert" className="text-xs font-semibold text-rose-600">
      {error}
    </p>
  );

  if (pasting) {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3"
        onKeyDown={closeOnEscape}
      >
        <form onSubmit={submit} className="bg-white w-full max-w-md rounded-2xl p-4 shadow-2xl">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-bold text-slate-900">Paste into {title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-600"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            From Notes, WhatsApp or anywhere else. Put each item on its own line, or use commas.
          </p>
          <textarea
            ref={pasteRef}
            rows={7}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'Milk\nEggs\nRice 5kg'}
            aria-label="List to paste"
            className={`w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none ${ui.focusBorder}`}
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
          {errorText}
          <div className="flex gap-2 mt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || newPasted.length === 0}
              className={`flex-1 py-2.5 rounded-xl ${ui.btnPrimary} disabled:opacity-50 text-sm font-semibold shadow`}
            >
              {newPasted.length === 0
                ? 'Add Items'
                : `Add ${newPasted.length} ${newPasted.length === 1 ? 'Item' : 'Items'}`}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center"
      onClick={onClose}
      onKeyDown={closeOnEscape}
    >
      <div
        className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-4 pb-6 sm:pb-4 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto sm:hidden" />
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Add to {title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="flex gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              // This field holds one line, so a longer list goes to the paste box.
              const clip = e.clipboardData.getData('text');
              if (!/\S[\r\n]+\s*\S/.test(clip)) return;
              e.preventDefault();
              setPasteText(clip);
            }}
            placeholder="e.g. Milk, eggs, soap"
            aria-label="Items to buy"
            className={`min-w-0 flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none ${ui.focusBorder} shadow-sm`}
          />
          <button
            type="submit"
            disabled={busy || typed.length === 0}
            className={`shrink-0 ${ui.btnIcon} px-4 rounded-xl font-semibold flex items-center justify-center shadow-sm active:scale-95 transition`}
            aria-label="Add to list"
          >
            <Plus className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => flushSync(() => setPasteText(''))}
            className="shrink-0 bg-slate-200 hover:bg-slate-300 text-slate-700 px-3.5 rounded-xl flex items-center justify-center transition"
            aria-label="Paste a list"
          >
            <ClipboardPaste className="w-4 h-4" />
          </button>
        </form>

        {errorText}

        {chips.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setText([...typed, chip].join(', '));
                  inputRef.current?.focus();
                }}
                className={`shrink-0 ${ui.chip} text-xs font-medium px-2.5 py-1 rounded-full active:scale-95 transition`}
              >
                + {chip}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
