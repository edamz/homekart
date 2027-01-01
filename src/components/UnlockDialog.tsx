'use client';

import React, { useState } from 'react';
import { Lock } from 'lucide-react';

interface UnlockDialogProps {
  title: string;
  numeric?: boolean;
  /** Resolves to an error message, or null once unlocked. */
  onSubmit: (value: string) => Promise<string | null>;
  cancelLabel?: string;
  onCancel?: () => void;
}

export default function UnlockDialog({
  title,
  numeric = false,
  onSubmit,
  cancelLabel = 'Cancel',
  onCancel,
}: UnlockDialogProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !value.trim()) return;
    setBusy(true);
    const message = await onSubmit(value.trim());
    setBusy(false);
    setError(message);
    if (message) setValue('');
  };

  return (
    <div className="above-keyboard fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <form
        onSubmit={handleSubmit}
        className="max-h-full overflow-y-auto bg-ui-0 w-full max-w-xs rounded-2xl p-4 shadow-2xl space-y-3"
      >
        <h2 className="text-base font-bold text-ui-900 flex items-center gap-1.5">
          <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
          {title}
        </h2>
        <input
          type="password"
          inputMode={numeric ? 'numeric' : 'text'}
          maxLength={numeric ? 6 : undefined}
          autoFocus
          aria-label={title}
          value={value}
          onChange={(e) => {
            setValue(numeric ? e.target.value.replace(/\D/g, '') : e.target.value);
            setError(null);
          }}
          className="w-full border border-ui-300 rounded-xl p-2.5 text-center text-xl tracking-[0.3em] text-ui-900 focus:outline-none focus:border-emerald-600"
        />
        {error && (
          <p
            role="alert"
            className="text-xs font-semibold text-rose-600 dark:text-rose-300 text-center"
          >
            {error}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-2 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700"
            >
              {cancelLabel}
            </button>
          )}
          <button
            type="submit"
            disabled={busy}
            className="flex-1 py-2 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold shadow"
          >
            {busy ? 'Checking...' : 'Unlock'}
          </button>
        </div>
      </form>
    </div>
  );
}
