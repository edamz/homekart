'use client';

import { figure } from '@/lib/money';
import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { partSends, type MyPart } from '@/lib/home-part';
import { formatTripDate } from '@/lib/trip-types';

/** The big card with someone's own part of the home budget, over whatever is open. */
export default function MyPartCard({
  mine,
  ui,
  formatMonth,
  onAnswer,
  onClose,
}: {
  mine: MyPart;
  ui: { btnPrimary: string; activeText: string; activeBgSoft: string };
  formatMonth: (monthKey: string) => string;
  /** Resolves to what went wrong, if anything did. */
  onAnswer: () => Promise<string | null>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { part, owed, holder, answer, started } = mine;
  const toSend = partSends(part);
  const before = part.from ? formatMonth(part.from).split(' ')[0] : 'last month';
  const isSent = answer?.kind === 'sent' && owed > 0;
  const lines = [
    { label: 'My Contribution', value: part.amount },
    { label: 'Keep for Groceries', value: part.keep },
    { label: 'Extra for the Month Before', value: Math.max(0, part.extra) },
    { label: 'Forwarded from the Month Before', value: Math.max(0, -part.extra) },
    // Only spelled out when it is added to something else.
    { label: `Left from ${before}, to Send`, value: Math.max(0, part.move) },
    { label: `${holder} Owes You for ${before}`, value: Math.max(0, -part.move) },
  ].filter(({ value }) => value > 0);
  const heading =
    owed > 0
      ? `Send to ${holder}`
      : owed < 0
        ? `${holder} Sends You`
        : started
          ? `${holder} Has It`
          : 'Nothing to Send';

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await onAnswer();
    setError(problem);
    setBusy(false);
  };

  return (
    <div className="pinned fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div
        role="dialog"
        aria-label="My Part"
        className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-ui-0 p-5 shadow-2xl"
      >
        <p className="text-center text-xs text-ui-500">{formatMonth(mine.month)}</p>
        <h2 className="text-center text-xl font-extrabold text-ui-900">My Part</h2>
        <div className={`mt-3 rounded-2xl p-4 text-center ${ui.activeBgSoft}`}>
          <p className="text-sm text-ui-600">{heading}</p>
          <p className={`text-5xl font-extrabold tabular-nums ${ui.activeText}`}>
            {owed === 0 ? (
              <Check className="mx-auto h-12 w-12" strokeWidth={3} />
            ) : (
              figure(Math.abs(owed))
            )}
          </p>
        </div>
        <dl className="mt-3 divide-y divide-ui-100 text-sm text-ui-600">
          {lines.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-3 py-2">
              <dt>{label}</dt>
              <dd className="font-bold tabular-nums text-ui-900">{figure(value)}</dd>
            </div>
          ))}
        </dl>
        {started && owed > 0 && owed !== toSend && (
          <p className="text-center text-[11px] text-ui-500">
            {holder} has marked the rest as done.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-2 text-center text-xs font-semibold text-rose-600 dark:text-rose-300"
          >
            {error}
          </p>
        )}
        {answer || (owed === 0 && started) ? (
          <>
            {isSent && (
              <p className="mt-2 text-center text-xs text-ui-600">
                You sent it on {formatTripDate(answer.on, false)}. {holder} hasn&apos;t marked it
                received yet.
              </p>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`mt-3 h-12 w-full rounded-xl text-sm font-bold ${ui.btnPrimary}`}
            >
              Close
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={send}
              className={`mt-3 h-12 w-full rounded-xl text-sm font-bold disabled:opacity-50 ${ui.btnPrimary}`}
            >
              {busy ? 'Saving...' : owed > 0 ? 'I’ve Sent It' : 'OK'}
            </button>
            {owed > 0 && (
              <button
                type="button"
                onClick={onClose}
                className="mt-1 h-11 w-full text-sm font-semibold text-ui-600"
              >
                Later
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
