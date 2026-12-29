'use client';

import React, { useRef, useState } from 'react';
import { Check, Download, Pencil, Plus, Share, Trash2 } from 'lucide-react';
import { toPng } from 'html-to-image';
import PendingEntries from '@/components/PendingEntries';
import ReportCard from '@/components/ReportCard';
import ItemBox from '@/components/ItemBox';
import SettleUp from '@/components/SettleUp';
import {
  cardClass,
  dateClass,
  DeleteButton,
  fieldClass,
  labelClass,
  mainButton,
  plainButton,
  Problem,
  type Look,
} from '@/components/TripForm';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { round } from '@/lib/report';
import { saveFile, shareFile } from '@/lib/save-file';
import { parseSmartLine } from '@/lib/supabase';
import { NAME_PILLS } from '@/lib/themes';
import { sharersOf, type Sharer } from '@/lib/trip-settle';
import {
  convert,
  daysBetween,
  formatTripDate,
  formatTripDates,
  HOME_CURRENCY,
  sumTrip,
  tripReport,
  TRIP_TYPE_INFO,
  TRIP_TYPES,
  type TripItem,
  type TripPerson,
  type TripType,
  type TripWithItems,
} from '@/lib/trip-types';
import type { SendTrip, Trips } from '@/lib/use-trips';
import { useTouch, useWide } from '@/lib/use-wide';

function NamePill({ person }: { person: TripPerson | undefined }) {
  return (
    <span
      className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        person ? NAME_PILLS[person.color] : 'bg-ui-100 text-ui-700'
      }`}
    >
      {person?.name ?? 'Someone Removed'}
    </span>
  );
}

/** What it came to against its budget. */
function Summary({
  trip,
  today,
  ui,
  formatMonth,
  onOpenSettings,
}: {
  trip: TripWithItems;
  today: string;
  ui: Look;
  formatMonth: (monthKey: string) => string;
  /** Left out without a connection. */
  onOpenSettings?: () => void;
}) {
  const { spent, types, months } = sumTrip(trip.items);
  const left = round((trip.budget ?? 0) - spent);
  const full = Math.max(trip.budget ?? 0, spent, 1);
  const day = daysBetween(trip.start, trip.end ?? today);
  const wide = useWide();
  const when = trip.end
    ? `${formatTripDates(trip.start, trip.end)} · ${day} ${day === 1 ? 'day' : 'days'}`
    : day > 0
      ? `Since ${formatTripDate(trip.start)} · Day ${day}`
      : `Starts ${formatTripDate(trip.start)}`;
  const bar = (
    <div className="mt-1 flex h-2.5 gap-px overflow-hidden rounded-full bg-ui-200">
      {types.map(({ type, amount }) => (
        <span
          key={type}
          className={TRIP_TYPE_INFO[type].dot}
          style={{ width: `${(amount / full) * 100}%` }}
        />
      ))}
    </div>
  );
  const byMonth = months.length > 1 && (
    <dl aria-label="By Month" className="mt-3 grid grid-cols-2 pc:grid-cols-4 gap-2">
      {months.map(([month, amount]) => (
        <div key={month} className="rounded-lg bg-ui-100 px-3 py-1.5">
          <dt className="text-[11px] text-ui-500">{formatMonth(month)}</dt>
          <dd className="text-sm font-bold tabular-nums text-ui-900">{amount.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  );
  const settingsButton = onOpenSettings && (
    <button
      type="button"
      onClick={onOpenSettings}
      className={`py-1.5 text-xs font-semibold ${ui.activeText}`}
    >
      Budget Settings
    </button>
  );

  if (wide) {
    const noteClass = 'text-xs text-ui-500';
    const bigClass = 'text-2xl font-extrabold leading-tight tabular-nums';
    return (
      <section aria-label={trip.name} className={`p-4 ${cardClass}`}>
        <div className="flex items-start gap-4">
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-4">
            <div className="min-w-0">
              <h2 className="break-words text-xs font-semibold text-ui-600">
                {trip.name}
                {trip.end && (
                  <span className="ml-1.5 rounded-full bg-ui-100 px-2 py-0.5 text-[11px] text-ui-600">
                    Ended
                  </span>
                )}
              </h2>
              <p className={`${bigClass} text-ui-900`}>
                {trip.budget === null ? 'No Budget' : trip.budget.toLocaleString()}
              </p>
              <p className={noteClass}>{when}</p>
            </div>
            <div>
              <p className={noteClass}>Spent</p>
              <p className={`${bigClass} text-ui-900`}>{spent.toLocaleString()}</p>
              {day > 0 && spent > 0 && (
                <p className={`${noteClass} tabular-nums`}>
                  {Math.round(spent / day).toLocaleString()} a day
                </p>
              )}
            </div>
            {trip.budget !== null && (
              <div>
                <p className={noteClass}>{left < 0 ? 'Over' : 'Left'}</p>
                <p
                  className={`${bigClass} ${
                    left < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {Math.abs(left).toLocaleString()}
                </p>
              </div>
            )}
          </div>
          <div className="-my-1.5 shrink-0">{settingsButton}</div>
        </div>
        <div className="mt-2">{bar}</div>
        {byMonth}
      </section>
    );
  }

  return (
    <section aria-label={trip.name} className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 break-words text-sm font-bold text-ui-700">{trip.name}</h2>
        {trip.end ? (
          <span className="shrink-0 rounded-full bg-ui-100 px-2.5 py-0.5 text-[11px] font-semibold text-ui-600">
            Ended
          </span>
        ) : (
          trip.budget !== null && (
            <strong className="text-2xl font-extrabold tabular-nums text-ui-900">
              {trip.budget.toLocaleString()}
            </strong>
          )
        )}
      </div>
      <p className="text-xs text-ui-500">
        {when}
        {trip.end && trip.budget !== null && ` · Budget ${trip.budget.toLocaleString()}`}
      </p>
      <div className="mt-1.5 flex items-baseline justify-between gap-3 text-xs text-ui-600">
        <span>
          Spent{' '}
          <strong className="text-lg font-extrabold tabular-nums text-ui-900">
            {spent.toLocaleString()}
          </strong>
        </span>
        {trip.budget !== null && (
          <span>
            {left < 0 ? 'Over' : 'Left'}{' '}
            <strong
              className={`text-lg font-extrabold tabular-nums ${
                left < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {Math.abs(left).toLocaleString()}
            </strong>
          </span>
        )}
      </div>
      {bar}
      {byMonth}
      {settingsButton && <div className="-mb-1 mt-1.5 text-right">{settingsButton}</div>}
    </section>
  );
}

type AddItem = (
  itemId: string,
  /** What it is until it is saved, with the amount at home. */
  shown: { items: string; amount: number },
  details: Record<string, unknown>
) => Promise<string | null>;

/** Adds what was spent, such as "Taxi 150". */
function AddSpending({
  trip,
  today,
  ui,
  onAdd,
}: {
  trip: TripWithItems;
  today: string;
  ui: Look;
  onAdd: AddItem;
}) {
  const [text, setText] = useState('');
  const [type, setType] = useState<TripType | null>(null);
  const [date, setDate] = useState(today);
  /** Whether amounts are typed in the trip's foreign money. */
  const [isForeign, setIsForeign] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { currency, rate } = isForeign ? trip : { currency: null, rate: null };
  const typed = currency ? parseSmartLine(text) : null;
  /** Kept until it is saved, so sending it again can't add it twice. */
  const idRef = useRef<string | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsed = parseSmartLine(text);
    if (!parsed || !(parsed.amount > 0)) {
      setError('Type what it was and the amount, such as Taxi 150.');
      return;
    }
    if (!type) {
      setError('Choose what it was for.');
      return;
    }
    idRef.current ??= crypto.randomUUID();
    setBusy(true);
    const amount = currency && rate ? convert(parsed.amount, rate) : parsed.amount;
    const problem = await onAdd(
      idRef.current,
      { items: parsed.items, amount },
      { ...parsed, type, date, ...(currency ? { currency, rate } : {}) }
    );
    setBusy(false);
    setError(problem);
    if (problem) return;
    idRef.current = null;
    setText('');
  };

  return (
    <form onSubmit={add} aria-label="Add Spending" className={`space-y-2.5 p-4 ${cardClass}`}>
      <h2 className="hidden text-sm font-bold text-ui-900 pc:block">Add Spending</h2>
      <div className="flex gap-2">
        <input
          type="text"
          data-add-box
          aria-label="What was it and how much"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            idRef.current = null;
          }}
          placeholder="e.g. Taxi 150"
          className={`flex-1 ${fieldClass} ${ui.focusBorder}`}
        />
        <button
          type="submit"
          aria-label="Add"
          disabled={busy || !text.trim()}
          className={`flex w-12 shrink-0 items-center justify-center rounded-xl ${ui.btnIcon}`}
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
      {trip.currency && trip.rate && (
        <div className="flex items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Amounts In"
            className="grid grid-cols-2 gap-1 rounded-lg bg-ui-100 p-0.5"
          >
            {[trip.currency, HOME_CURRENCY].map((code, index) => (
              <button
                key={code}
                type="button"
                aria-pressed={isForeign === (index === 0)}
                onClick={() => {
                  setIsForeign(index === 0);
                  idRef.current = null;
                }}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  isForeign === (index === 0) ? 'bg-ui-0 text-ui-900 shadow-sm' : 'text-ui-600'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
          {typed && rate && (
            <span className="text-xs font-semibold tabular-nums text-ui-700">
              = {convert(typed.amount, rate).toLocaleString()} {HOME_CURRENCY}
            </span>
          )}
        </div>
      )}
      <div role="group" aria-label="What It Was For" className="flex flex-wrap gap-1.5">
        {TRIP_TYPES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={type === option}
            onClick={() => {
              setType(option);
              setError(null);
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
              type === option
                ? 'border-ui-900 bg-ui-900 text-ui-0'
                : 'border-ui-300 bg-ui-0 text-ui-700'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${TRIP_TYPE_INFO[option].dot}`} />
            {TRIP_TYPE_INFO[option].label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold text-ui-600">
        Day
        <input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={`rounded-lg border border-ui-300 bg-ui-0 px-2 py-1 text-base pc:text-sm font-normal text-ui-900 focus:outline-none ${ui.focusBorder}`}
        />
      </label>
      <Problem text={error} />
    </form>
  );
}

/** Changes or deletes one thing that was bought. */
function ItemForm({
  item,
  sharers,
  payers,
  ui,
  onSend,
  onClose,
}: {
  item: TripItem;
  /** Who can have paid. */
  payers: TripPerson[];
  /** Who can share it, or nobody when the cost isn't split. */
  sharers: Sharer[];
  ui: Look;
  onSend: SendTrip;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [items, setItems] = useState(item.items);
  const { foreign } = item;
  const [amount, setAmount] = useState(String(foreign?.amount ?? item.amount));
  const [sharing, setSharing] = useState(() =>
    sharers
      .filter(({ ids }) => !item.for || ids.some((id) => item.for?.includes(id)))
      .map(({ id }) => id)
  );
  const [type, setType] = useState(item.type);
  const [date, setDate] = useState(item.date);
  const [by, setBy] = useState(item.by);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const problem = await onSend({ item_id: item.id, ...body });
    setBusy(false);
    setError(problem);
    if (!problem) onClose();
  };

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        send({
          action: 'change_item',
          items,
          amount,
          type,
          date,
          by,
          ...(foreign ? { currency: foreign.currency, rate: foreign.rate } : {}),
          // While the cost isn't split, who shared it is left as it was.
          ...(sharers.length > 0
            ? { for: sharers.filter(({ id }) => sharing.includes(id)).flatMap(({ ids }) => ids) }
            : item.for
              ? { for: item.for }
              : {}),
        });
      }}
      aria-label={`Change ${item.items}`}
      className="space-y-2.5 py-3"
    >
      <div className="grid grid-cols-2 gap-2.5">
        <label className={`col-span-2 ${labelClass}`}>
          Item
          <ItemBox
            aria-label="Item"
            value={items}
            onChange={setItems}
            onEnter={() => formRef.current?.requestSubmit()}
            className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
          />
        </label>
        <label className={labelClass}>
          Amount{foreign && ` in ${foreign.currency}`}
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
          />
        </label>
        <label className={labelClass}>
          For
          <select
            value={type}
            onChange={(e) => setType(e.target.value as TripType)}
            className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
          >
            {TRIP_TYPES.map((option) => (
              <option key={option} value={option}>
                {TRIP_TYPE_INFO[option].label}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Day
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`mt-1 ${dateClass} ${ui.focusBorder}`}
          />
        </label>
        {payers.length > 1 && (
          <label className={labelClass}>
            Paid By
            <select
              value={by}
              onChange={(e) => setBy(e.target.value)}
              className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
            >
              {payers.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {foreign && (
        <p className="text-[11px] text-ui-500">
          {convert(Number(amount) || 0, foreign.rate).toLocaleString()} {HOME_CURRENCY} at{' '}
          {foreign.rate}
        </p>
      )}
      {sharers.length > 1 && (
        <div role="group" aria-label="Shared By">
          <span className={labelClass}>Shared By</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sharers.map((sharer) => {
              const on = sharing.includes(sharer.id);
              return (
                <button
                  key={sharer.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setSharing(
                      on ? sharing.filter((id) => id !== sharer.id) : [...sharing, sharer.id]
                    )
                  }
                  className={`flex max-w-full items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    on ? 'bg-ui-900 text-ui-0' : 'bg-ui-100 text-ui-500'
                  }`}
                >
                  {on && <Check className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{sharer.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <Problem text={error} />
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`flex-1 ${mainButton} ${ui.btnPrimary}`}>
          Save
        </button>
        <button type="button" onClick={onClose} className={plainButton}>
          Cancel
        </button>
        <DeleteButton label="Delete" busy={busy} onDelete={() => send({ action: 'remove_item' })} />
      </div>
    </form>
  );
}

/** Everything bought, the newest day first. */
function Spending({
  trip,
  people,
  canEdit,
  ui,
  formatDay,
  onSend,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  canEdit: boolean;
  ui: Look;
  formatDay: (iso: string) => string;
  onSend: SendTrip;
}) {
  const wide = useWide();
  const [openId, setOpenId] = useState<string | null>(null);
  /** Being asked about before it is deleted, on a PC. */
  const [removing, setRemoving] = useState<{ id: string; error?: string; busy?: boolean } | null>(
    null
  );
  const days = [...new Set(trip.items.map((item) => item.date))].sort().reverse();
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name;
  const sharers = trip.split === 'none' ? [] : sharersOf(trip, people);
  /** Such as "Kudey only", when not everyone shares it. */
  const sharedBy = (item: TripItem) => {
    const some = sharers.filter(({ ids }) => ids.some((id) => item.for?.includes(id)));
    return some.length > 0 && some.length < sharers.length
      ? ` · For ${some.map(({ name }) => name).join(', ')}`
      : '';
  };
  // Another year than the budget began in is written out.
  const year = trip.start.slice(0, 4);

  const remove = async (id: string) => {
    setRemoving({ id, busy: true });
    const problem = await onSend({ item_id: id, action: 'remove_item' });
    setRemoving(problem ? { id, error: problem } : null);
  };

  return (
    <div className={wide ? `space-y-3 p-4 ${cardClass}` : 'space-y-2'}>
      {wide && (
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-ui-900">Spending</h2>
          <span className="text-xs text-ui-500">
            {trip.items.length === 0
              ? 'Nothing yet'
              : `${trip.items.length} ${trip.items.length === 1 ? 'item' : 'items'}`}
          </span>
        </div>
      )}
      {days.map((day) => {
        const items = trip.items
          .filter((item) => item.date === day)
          .sort((a, b) => b.added.localeCompare(a.added));
        const total = items.reduce((sum, item) => sum + item.amount, 0);
        return (
          <section key={day} aria-label={formatDay(day)}>
            <div className="flex justify-between px-1.5 pb-1 text-xs font-bold text-ui-700">
              <h3>
                {formatDay(day)}
                {!day.startsWith(year) && `, ${day.slice(0, 4)}`}
              </h3>
              <span className="tabular-nums">{round(total).toLocaleString()}</span>
            </div>
            <ul
              className={`divide-y divide-ui-100 ${
                wide ? 'border-t border-ui-100 px-1.5' : `px-3.5 ${cardClass}`
              }`}
            >
              {items.map((item) => {
                const row = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm text-ui-900">{item.items}</span>
                      <span className="flex items-center gap-1.5 text-[11px] text-ui-500">
                        <span
                          className={`shrink-0 h-1.5 w-1.5 rounded-full ${TRIP_TYPE_INFO[item.type].dot}`}
                        />
                        {TRIP_TYPE_INFO[item.type].label}
                        {trip.members.length > 1 && ` · ${nameOf(item.by) ?? 'Someone Removed'}`}
                        {item.foreign &&
                          ` · ${item.foreign.amount.toLocaleString()} ${item.foreign.currency}`}
                        {sharedBy(item)}
                      </span>
                    </span>
                    <strong className="shrink-0 text-sm tabular-nums text-ui-900">
                      {item.amount.toLocaleString()}
                    </strong>
                  </>
                );
                const rowClass = 'flex w-full items-center justify-between gap-3 py-2 text-left';
                return (
                  <li key={item.id}>
                    {openId === item.id ? (
                      <ItemForm
                        item={item}
                        payers={people.filter(
                          (person) => trip.members.includes(person.id) || person.id === item.by
                        )}
                        sharers={sharers}
                        ui={ui}
                        onSend={onSend}
                        onClose={() => setOpenId(null)}
                      />
                    ) : canEdit && removing?.id === item.id ? (
                      <div className="flex flex-wrap items-center gap-2 py-2 text-sm text-ui-800">
                        <span className="min-w-0 flex-1 break-words">Delete {item.items}?</span>
                        <button
                          type="button"
                          onClick={() => setRemoving(null)}
                          className="px-2 py-1.5 text-xs font-semibold text-ui-600"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          disabled={removing.busy}
                          onClick={() => remove(item.id)}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Delete
                        </button>
                        <Problem text={removing.error ?? null} />
                      </div>
                    ) : canEdit && wide ? (
                      <div className="flex items-center">
                        <button
                          type="button"
                          aria-label={`Change ${item.items}, ${item.amount.toLocaleString()}`}
                          onClick={() => setOpenId(item.id)}
                          className={rowClass}
                        >
                          {row}
                          <Pencil className="h-3.5 w-3.5 shrink-0 text-ui-400" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.items}`}
                          onClick={() => setRemoving({ id: item.id })}
                          className="-mr-1.5 shrink-0 p-2.5 text-ui-400 hover:text-rose-600 dark:hover:text-rose-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : canEdit ? (
                      <button
                        type="button"
                        aria-label={`Change ${item.items}, ${item.amount.toLocaleString()}`}
                        onClick={() => setOpenId(item.id)}
                        className={rowClass}
                      >
                        {row}
                      </button>
                    ) : (
                      <div className={rowClass}>{row}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** What it went on and who paid, with a picture of it all to keep or send. */
function Breakdown({
  trip,
  people,
  themeKey,
  ui,
  formatMonth,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  themeKey: ReportThemeKey;
  ui: Look;
  formatMonth: (monthKey: string) => string;
}) {
  const onPhone = useTouch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const { types, people: paid } = sumTrip(trip.items);
  if (types.length === 0) return null;
  const most = Math.max(...types.map(({ amount }) => amount));
  const theme = REPORT_THEMES[themeKey];
  const ImageIcon = onPhone ? Share : Download;

  const saveImage = async () => {
    if (!cardRef.current) return;
    setBusy(true);
    setError(null);
    try {
      const image = await fetch(await toPng(cardRef.current, { pixelRatio: 3 }));
      const name = trip.name.replace(/[^\p{L}\p{N}]+/gu, '-');
      const file = new File([await image.blob()], `HomeKart-${name}.png`, { type: 'image/png' });
      if (onPhone) await shareFile(file);
      else saveFile(file);
    } catch (err) {
      // Closing the share sheet isn't a problem.
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        console.error('Saving the picture failed', err);
        setError('Could not make the picture.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section aria-label="Where It Went" className={`p-4 ${cardClass}`}>
        <h2 className="text-sm font-bold text-ui-700">Where It Went</h2>
        <ul className="mt-2 space-y-2">
          {types.map(({ type, amount }) => (
            <li key={type} className="text-xs text-ui-700">
              <span className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${TRIP_TYPE_INFO[type].dot}`} />
                  {TRIP_TYPE_INFO[type].label}
                </span>
                <strong className="text-sm tabular-nums text-ui-900">
                  {amount.toLocaleString()}
                </strong>
              </span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ui-100">
                <span
                  className={`block h-full rounded-full ${TRIP_TYPE_INFO[type].dot}`}
                  style={{ width: `${(amount / most) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      </section>
      {trip.members.length > 1 && (
        <section aria-label="Who Paid" className={`p-4 ${cardClass}`}>
          <h2 className="text-sm font-bold text-ui-700">Who Paid</h2>
          <ul className="mt-2 space-y-1.5">
            {paid.map(([id, amount]) => (
              <li key={id} className="flex items-center justify-between gap-3">
                <NamePill person={people.find((person) => person.id === id)} />
                <strong className="text-sm tabular-nums text-ui-900">
                  {amount.toLocaleString()}
                </strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={saveImage}
        className={`flex w-full items-center justify-center gap-1.5 ${mainButton} ${ui.btnPrimary}`}
      >
        <ImageIcon className="h-4 w-4" />
        {onPhone ? 'Share Image' : 'Save Image'}
      </button>
      <Problem text={error} />
      {/* The picture is made from this, out of sight. */}
      <div aria-hidden className="pointer-events-none fixed left-[-200vw] top-0 w-[24rem]">
        <div ref={cardRef} className={`rounded-2xl overflow-hidden ${theme.outerCanvas}`}>
          <ReportCard report={tripReport(trip, people, formatMonth)} theme={theme} />
        </div>
      </div>
    </>
  );
}

/** Budgets for a trip or an event, which run across months and never count in a monthly one. */
export default function ShortTerm({
  trip,
  people,
  trips,
  myId,
  isOffline = false,
  today,
  themeKey,
  ui,
  formatMonth,
  formatDay,
  onOpenSettings,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  trips: Trips;
  myId: string;
  /** Opened without a connection, where only adding works. */
  isOffline?: boolean;
  /** Today's date in the Maldives. */
  today: string;
  themeKey: ReportThemeKey;
  ui: Look;
  formatMonth: (monthKey: string) => string;
  formatDay: (iso: string) => string;
  /** Left out without a connection. */
  onOpenSettings?: () => void;
}) {
  const wide = useWide();
  const { send } = trips;
  const canEdit = trips.canRecord && !isOffline;

  const summary = (
    <Summary
      trip={trip}
      today={today}
      ui={ui}
      formatMonth={formatMonth}
      onOpenSettings={onOpenSettings}
    />
  );
  const add = trips.canRecord && !trip.end && (
    <AddSpending
      trip={trip}
      today={today}
      ui={ui}
      onAdd={(itemId, shown, details) => trips.add(trip.id, itemId, shown, details)}
    />
  );
  const spending = (
    <Spending
      trip={trip}
      people={people}
      canEdit={canEdit}
      ui={ui}
      formatDay={formatDay}
      onSend={(body) => send({ id: trip.id, ...body })}
    />
  );
  const waiting = (
    <div className="-mx-3 empty:hidden">
      <PendingEntries
        entries={trips.pending.filter((item) => item.trip_id === trip.id && item.by === trips.myId)}
        onDiscard={trips.discard}
      />
    </div>
  );
  const settle = (
    <SettleUp
      trip={trip}
      people={people}
      canEdit={canEdit}
      ui={ui}
      onSend={(body) => send({ id: trip.id, ...body })}
    />
  );
  const breakdown = (
    <Breakdown trip={trip} people={people} themeKey={themeKey} ui={ui} formatMonth={formatMonth} />
  );
  return (
    <main className="flex-1 space-y-3 px-3 pt-3">
      {!isOffline && <Problem text={trips.error} />}
      {wide ? (
        <>
          {summary}
          <div className="grid grid-cols-[minmax(0,1fr)_18rem] items-start gap-3 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
            <div className="flex flex-col gap-3">
              {waiting}
              {spending}
            </div>
            <div className="space-y-3">
              {add}
              {settle}
              {breakdown}
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          {summary}
          {add}
          {waiting}
          {settle}
          {breakdown}
          {spending}
        </div>
      )}
    </main>
  );
}
