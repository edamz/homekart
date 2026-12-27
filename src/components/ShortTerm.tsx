'use client';

import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Share } from 'lucide-react';
import { toPng } from 'html-to-image';
import ReportCard from '@/components/ReportCard';
import TripForm, {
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
import {
  daysBetween,
  formatTripDate,
  formatTripDates,
  sumTrip,
  tripReport,
  TRIP_TYPE_INFO,
  TRIP_TYPES,
  type TripItem,
  type TripPerson,
  type TripType,
  type TripWithItems,
} from '@/lib/trip-types';
import { useTrips, type SendTrip } from '@/lib/use-trips';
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

/** What it came to against its budget, with changing and ending it. */
function Summary({
  trip,
  people,
  myId,
  today,
  canEdit,
  ui,
  formatMonth,
  onSend,
  onStay,
  onRemoved,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  myId: string;
  today: string;
  canEdit: boolean;
  ui: Look;
  formatMonth: (monthKey: string) => string;
  onSend: SendTrip;
  /** Keeps this budget open once it has ended. */
  onStay: () => void;
  onRemoved: () => void;
}) {
  const [open, setOpen] = useState<'change' | 'end' | null>(null);
  const [end, setEnd] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { spent, types, months } = sumTrip(trip.items);
  const left = round((trip.budget ?? 0) - spent);
  const full = Math.max(trip.budget ?? 0, spent, 1);
  const day = daysBetween(trip.start, trip.end ?? today);
  const linkClass = 'py-1.5 text-xs font-semibold disabled:opacity-50';

  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    const problem = await onSend({ id: trip.id, ...body });
    setBusy(false);
    setError(problem);
    if (!problem) setOpen(null);
  };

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
        {trip.end
          ? `${formatTripDates(trip.start, trip.end)} · ${day} ${day === 1 ? 'day' : 'days'}`
          : day > 0
            ? `Since ${formatTripDate(trip.start)} · Day ${day}`
            : `Starts ${formatTripDate(trip.start)}`}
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
      <div className="mt-1 flex h-2.5 gap-px overflow-hidden rounded-full bg-ui-200">
        {types.map(({ type, amount }) => (
          <span
            key={type}
            className={TRIP_TYPE_INFO[type].dot}
            style={{ width: `${(amount / full) * 100}%` }}
          />
        ))}
      </div>
      {months.length > 1 && (
        <dl aria-label="By Month" className="mt-3 grid grid-cols-2 gap-2">
          {months.map(([month, amount]) => (
            <div key={month} className="rounded-lg bg-ui-100 px-3 py-1.5">
              <dt className="text-[11px] text-ui-500">{formatMonth(month)}</dt>
              <dd className="text-sm font-bold tabular-nums text-ui-900">
                {amount.toLocaleString()}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {canEdit && trip.can_manage && open === null && (
        <div className="mt-1.5 -mb-1 flex justify-between gap-3">
          <button
            type="button"
            onClick={() => setOpen('change')}
            className={`${linkClass} ${ui.activeText}`}
          >
            Change
          </button>
          {trip.end ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => send({ action: 'open_again' })}
              className={`${linkClass} text-ui-600`}
            >
              Open Again
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setOpen('end')}
              className={`${linkClass} text-ui-600`}
            >
              End Budget
            </button>
          )}
        </div>
      )}
      {open === 'change' && (
        <div className="mt-3 border-t border-ui-100 pt-3">
          <TripForm
            trip={trip}
            people={people}
            myId={myId}
            today={today}
            ui={ui}
            onSend={onSend}
            onDone={(id) => (id ? setOpen(null) : onRemoved())}
            onCancel={() => setOpen(null)}
          />
        </div>
      )}
      {open === 'end' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy) return;
            onStay();
            send({ action: 'end', end });
          }}
          className="mt-3 space-y-2.5 border-t border-ui-100 pt-3"
        >
          <label className={labelClass}>
            Last Day
            <input
              type="date"
              required
              min={trip.start}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className={`mt-1 ${dateClass} ${ui.focusBorder}`}
            />
          </label>
          <p className="text-[11px] text-ui-500">
            It stays saved, and you can open it again if something is missing.
          </p>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className={`flex-1 ${mainButton} ${ui.btnPrimary}`}
            >
              {busy ? 'Saving...' : 'End It'}
            </button>
            <button type="button" onClick={() => setOpen(null)} className={plainButton}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <Problem text={error} />
    </section>
  );
}

/** Adds what was spent, such as "Taxi 150". */
function AddSpending({
  today,
  ui,
  onAdd,
}: {
  today: string;
  ui: Look;
  onAdd: (item: Record<string, unknown>) => Promise<string | null>;
}) {
  const [text, setText] = useState('');
  const [type, setType] = useState<TripType | null>(null);
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
    const problem = await onAdd({ item_id: idRef.current, ...parsed, type, date });
    setBusy(false);
    setError(problem);
    if (problem) return;
    idRef.current = null;
    setText('');
  };

  return (
    <form onSubmit={add} aria-label="Add Spending" className={`space-y-2.5 p-4 ${cardClass}`}>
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
  payers,
  ui,
  onSend,
  onClose,
}: {
  item: TripItem;
  /** Who can have paid. */
  payers: TripPerson[];
  ui: Look;
  onSend: SendTrip;
  onClose: () => void;
}) {
  const [items, setItems] = useState(item.items);
  const [amount, setAmount] = useState(String(item.amount));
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
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) send({ action: 'change_item', items, amount, type, date, by });
      }}
      aria-label={`Change ${item.items}`}
      className="space-y-2.5 py-3"
    >
      <div className="grid grid-cols-2 gap-2.5">
        <label className={labelClass}>
          Item
          <input
            type="text"
            value={items}
            onChange={(e) => setItems(e.target.value)}
            className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
          />
        </label>
        <label className={labelClass}>
          Amount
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
  const [openId, setOpenId] = useState<string | null>(null);
  const days = [...new Set(trip.items.map((item) => item.date))].sort().reverse();
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name;
  // Another year than the budget began in is written out.
  const year = trip.start.slice(0, 4);

  return (
    <div className="space-y-2">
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
            <ul className={`divide-y divide-ui-100 px-3.5 ${cardClass}`}>
              {items.map((item) => {
                const row = (
                  <>
                    <span className="min-w-0">
                      <span className="block break-words text-sm text-ui-900">{item.items}</span>
                      <span className="flex items-center gap-1.5 text-[11px] text-ui-500">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${TRIP_TYPE_INFO[item.type].dot}`}
                        />
                        {TRIP_TYPE_INFO[item.type].label}
                        {trip.members.length > 1 && ` · ${nameOf(item.by) ?? 'Someone Removed'}`}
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
                        ui={ui}
                        onSend={onSend}
                        onClose={() => setOpenId(null)}
                      />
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
  myId,
  canEdit,
  openId,
  onOpen,
  onNew,
  refreshCount,
  apiFetch,
  today,
  themeKey,
  ui,
  formatMonth,
  formatDay,
}: {
  myId: string;
  canEdit: boolean;
  /** The budget that was opened. Otherwise it is the latest running one. */
  openId: string | null;
  onOpen: (id: string | null) => void;
  /** Opens the form for a new budget. */
  onNew: () => void;
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Today's date in the Maldives. */
  today: string;
  themeKey: ReportThemeKey;
  ui: Look;
  formatMonth: (monthKey: string) => string;
  formatDay: (iso: string) => string;
}) {
  const { data, error, send } = useTrips(true, refreshCount, apiFetch);
  const wide = useWide();

  if (!data) {
    return (
      <main className="flex-1 px-3 pt-3">
        <p role={error ? 'alert' : undefined} className="py-8 text-center text-xs text-ui-500">
          {error ?? 'Loading...'}
        </p>
      </main>
    );
  }

  const running = data.trips.filter((trip) => !trip.end);
  const ended = data.trips.filter((trip) => trip.end);
  const trip = data.trips.find((other) => other.id === openId) ?? running[0];
  const goBack = trip?.end ? () => onOpen(null) : null;

  const top = (
    <>
      <Problem text={error} />
      {goBack && (
        <button
          type="button"
          onClick={goBack}
          className={`-ml-1 flex items-center gap-0.5 py-1 text-xs font-semibold ${ui.activeText}`}
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </button>
      )}
      {!goBack && running.length > 1 && (
        <div role="group" aria-label="Running Budgets" className="flex flex-wrap gap-1.5">
          {running.map((other) => (
            <button
              key={other.id}
              type="button"
              aria-pressed={other.id === trip?.id}
              onClick={() => onOpen(other.id)}
              className={`max-w-full truncate rounded-full border px-3 py-1.5 text-xs font-semibold ${
                other.id === trip?.id
                  ? 'border-ui-900 bg-ui-900 text-ui-0'
                  : 'border-ui-300 bg-ui-0 text-ui-700'
              }`}
            >
              {other.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
  const others = !goBack && (
    <>
      {trip && canEdit && (
        <button
          type="button"
          onClick={onNew}
          className={`flex w-full items-center justify-center gap-1 ${plainButton}`}
        >
          <Plus className="h-4 w-4" />
          Start Another
        </button>
      )}
      {ended.length > 0 && (
        <section aria-label="Ended Budgets">
          <h2 className="px-1.5 pb-1 text-xs font-bold text-ui-700">Ended</h2>
          <ul className={`divide-y divide-ui-100 ${cardClass}`}>
            {ended.map((other) => (
              <li key={other.id}>
                <button
                  type="button"
                  onClick={() => {
                    onOpen(other.id);
                    window.scrollTo(0, 0);
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-ui-900">
                      {other.name}
                    </span>
                    <span className="text-[11px] text-ui-500">
                      {formatTripDates(other.start, other.end ?? other.start)}
                    </span>
                  </span>
                  <strong className="text-sm tabular-nums text-ui-900">
                    {sumTrip(other.items).spent.toLocaleString()}
                  </strong>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ui-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );

  if (!trip) {
    return (
      <main className="flex-1 space-y-3 px-3 pt-3 pc:w-full pc:max-w-xl">
        {top}
        <section className={`p-4 text-center ${cardClass}`}>
          <h2 className="text-sm font-bold text-ui-700">No Short-Term Budget Running</h2>
          <p className="mt-1 text-xs text-ui-500">
            For a trip or an event. It is not part of the monthly budget, and runs until you end it.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={onNew}
              className={`mt-3 w-full ${mainButton} ${ui.btnPrimary}`}
            >
              Start One
            </button>
          )}
        </section>
        {others}
      </main>
    );
  }

  const summary = (
    <Summary
      trip={trip}
      people={data.people}
      myId={myId}
      today={today}
      canEdit={canEdit}
      ui={ui}
      formatMonth={formatMonth}
      onSend={send}
      onStay={() => onOpen(trip.id)}
      onRemoved={() => onOpen(null)}
    />
  );
  const add = canEdit && !trip.end && (
    <AddSpending
      today={today}
      ui={ui}
      onAdd={(item) => send({ action: 'add_item', id: trip.id, ...item })}
    />
  );
  const spending = (
    <Spending
      trip={trip}
      people={data.people}
      canEdit={canEdit}
      ui={ui}
      formatDay={formatDay}
      onSend={(body) => send({ id: trip.id, ...body })}
    />
  );
  const breakdown = (
    <Breakdown
      trip={trip}
      people={data.people}
      themeKey={themeKey}
      ui={ui}
      formatMonth={formatMonth}
    />
  );
  return (
    <main className="flex-1 space-y-3 px-3 pt-3">
      {top}
      {/* Nothing half typed for one budget may end up in another. */}
      {wide ? (
        <div key={trip.id} className="grid grid-cols-2 items-start gap-3">
          <div className="space-y-3">
            {summary}
            {add}
            {spending}
          </div>
          <div className="space-y-3">
            {breakdown}
            {others}
          </div>
        </div>
      ) : (
        <div key={trip.id} className="space-y-3">
          {summary}
          {add}
          {breakdown}
          {spending}
          {others}
        </div>
      )}
    </main>
  );
}
