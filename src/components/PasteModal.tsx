'use client';

import React from 'react';
import { X } from 'lucide-react';

interface PasteModalProps {
  ui: {
    btnPrimary: string;
    focusBorder: string;
  };
  pasteText: string;
  setPasteText: (v: string) => void;
  pasteTextareaRef?: React.Ref<HTMLTextAreaElement>;
  onClose: () => void;
  onImport: () => void;
  error: string | null;
  saving: boolean;
}

export default function PasteModal({
  ui,
  pasteText,
  setPasteText,
  pasteTextareaRef,
  onClose,
  onImport,
  error,
  saving,
}: PasteModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <div className="bg-white w-full max-w-md rounded-2xl p-4 shadow-2xl">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-bold text-slate-900">
            Paste from Apple Notes
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-3">
          Paste multiple lines (e.g. <code>Eggs, chicken 210</code>). Each line
          ending in a price will be added automatically.
        </p>
        <textarea
          ref={pasteTextareaRef}
          rows={7}
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder={`Apples, banana, noodles 87\nHoney, yoghurt 122\nButter 40`}
          className={`w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none ${ui.focusBorder}`}
        />
        {error && (
          <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <div className="flex gap-2 mt-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onImport}
            disabled={saving}
            className={`flex-1 py-2.5 rounded-xl ${ui.btnPrimary} disabled:opacity-50 text-sm font-semibold shadow`}
          >
            {saving ? 'Importing...' : 'Import Lines'}
          </button>
        </div>
      </div>
    </div>
  );
}