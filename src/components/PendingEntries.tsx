'use client';

import { figure } from '@/lib/money';
import React from 'react';
import { CloudOff, X } from 'lucide-react';

export default function PendingEntries({
  entries,
  onDiscard,
}: {
  entries: Array<{ id: string; items: string; amount: number; error?: string }>;
  onDiscard: (id: string) => void;
}) {
  if (entries.length === 0) return null;
  return (
    <div className="mx-3 mt-3 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-300 rounded-lg px-3 py-2 text-xs">
      <p className="flex items-center gap-1.5 font-semibold">
        <CloudOff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
        Waiting to send ({entries.length}), not in the total yet
      </p>
      <ul>
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-center justify-between gap-2 pt-1.5">
            <span className="min-w-0 break-words">
              {entry.items} · <strong>{figure(entry.amount)}</strong>
              {entry.error && (
                <span className="block text-rose-700 dark:text-rose-300">{entry.error}</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => onDiscard(entry.id)}
              className="shrink-0 p-1 text-amber-700 dark:text-amber-300 hover:text-rose-600 dark:hover:text-rose-200"
              aria-label={`Discard ${entry.items}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
