'use client';

import React, { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { cardClass, Problem, type Look } from '@/components/TripForm';
import { round } from '@/lib/report';
import { getMaldivesDateKey } from '@/lib/supabase';
import { settleTrip, type Transfer } from '@/lib/trip-settle';
import { formatTripDate, type TripPerson, type TripWithItems } from '@/lib/trip-types';
import type { SendTrip } from '@/lib/use-trips';

/** Who owes whom for a trip whose cost is shared. */
export default function SettleUp({
  trip,
  people,
  canEdit,
  ui,
  onSend,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  canEdit: boolean;
  ui: Look;
  onSend: SendTrip;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Kept until it is saved, so tapping again can't mark it paid twice. */
  const idsRef = useRef(new Map<string, string>());
  if (trip.split === 'none' || trip.members.length < 2 || trip.items.length === 0) return null;
  const { sharers, transfers, nameOf } = settleTrip(trip, people);
  const payments = [...trip.payments].sort((a, b) => a.added.localeCompare(b.added));
  const isSettled = transfers.length === 0;

  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const problem = await onSend(body);
    setBusy(false);
    setError(problem);
    return problem === null;
  };
  const markPaid = async ({ from, to, amount }: Transfer) => {
    const key = `${from.id}:${to.id}:${amount}`;
    const id = idsRef.current.get(key) ?? crypto.randomUUID();
    idsRef.current.set(key, id);
    const saved = await send({ action: 'pay', payment_id: id, from: from.id, to: to.id, amount });
    if (saved) idsRef.current.delete(key);
  };

  return (
    <section aria-label="Settle Up" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">Settle Up</h2>
        {isSettled ? (
          <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
            All Settled
          </span>
        ) : (
          !trip.end && <span className="text-xs text-ui-500">So Far</span>
        )}
      </div>
      <ul className="mt-2 space-y-2">
        {transfers.map((transfer) => (
          <li
            key={`${transfer.from.id}:${transfer.to.id}`}
            className="flex items-center justify-between gap-3 rounded-xl bg-ui-100 px-3 py-2.5"
          >
            <span className="min-w-0">
              <span className="block break-words text-xs text-ui-700">
                <strong className="text-ui-900">{transfer.from.name}</strong>{' '}
                {transfer.from.ids.length > 1 ? 'send' : 'sends'}{' '}
                <strong className="text-ui-900">{transfer.to.name}</strong>
              </span>
              <span className="block text-lg font-extrabold tabular-nums text-ui-900">
                {transfer.amount.toLocaleString()}
              </span>
            </span>
            {canEdit && (
              <button
                type="button"
                disabled={busy}
                aria-label={`Mark paid: ${transfer.from.name} to ${transfer.to.name}`}
                onClick={() => markPaid(transfer)}
                className={`h-9 shrink-0 rounded-full px-3 text-xs font-semibold disabled:opacity-50 ${ui.btnPrimary}`}
              >
                Mark Paid
              </button>
            )}
          </li>
        ))}
      </ul>
      {payments.length > 0 && (
        <ul aria-label="Paid" className="mt-2 space-y-1">
          {payments.map((payment) => (
            <li
              key={payment.id}
              className="flex items-center justify-between gap-3 text-xs text-ui-600"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={3} />
                <span className="min-w-0 break-words">
                  {nameOf(payment.from)} sent {nameOf(payment.to)}{' '}
                  <strong className="tabular-nums text-ui-900">
                    {payment.amount.toLocaleString()}
                  </strong>{' '}
                  · {formatTripDate(getMaldivesDateKey(new Date(payment.added)), false)}
                </span>
              </span>
              {canEdit && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => send({ action: 'unpay', payment_id: payment.id })}
                  className="shrink-0 py-1.5 font-semibold underline underline-offset-2 disabled:opacity-50"
                >
                  Undo
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <table className="mt-3 w-full border-t border-ui-100 text-xs tabular-nums text-ui-600">
        <thead>
          <tr className="text-[11px] text-ui-500">
            <th className="pt-2 text-left font-normal">
              {trip.split === 'family' ? 'Each Family' : 'Each Person'}
            </th>
            <th className="pt-2 text-right font-normal">Paid</th>
            <th className="pt-2 text-right font-normal">Share</th>
          </tr>
        </thead>
        <tbody>
          {sharers.map((sharer) => (
            <tr key={sharer.id}>
              <td className="break-words py-0.5 font-semibold text-ui-900">{sharer.name}</td>
              <td className="py-0.5 text-right">{sharer.paid.toLocaleString()}</td>
              <td className="py-0.5 text-right">{round(sharer.share).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Problem text={error} />
    </section>
  );
}
