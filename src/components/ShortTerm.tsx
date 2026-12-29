'use client';

import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, Download, Pencil, Plus, Share, Trash2 } from 'lucide-react';
import { toPng } from 'html-to-image';
import PendingEntries from '@/components/PendingEntries';
import ReportCard from '@/components/ReportCard';
import Choice from '@/components/Choice';
import {
  AddButton,
  AddFrame,
  EditForm,
  FoundBar,
  rowBinClass,
  SearchBox,
  UndoBar,
} from '@/components/SpendingParts';
import SettleUp from '@/components/SettleUp';
import {
  cardClass,
  fieldClass,
  labelClass,
  mainButton,
  Problem,
  type Look,
} from '@/components/TripForm';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { round } from '@/lib/report';
import { HEARTBEAT_MS, revealRow } from '@/lib/reveal';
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

type ListLook = Look & { activeBgSoft: string; beat: string };
/** How long a delete can be undone. */
const UNDO_MS = 5000;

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
  panel,
  open,
  again,
  inputRef,
  onAdd,
  onClose,
}: {
  trip: TripWithItems;
  today: string;
  ui: Look;
  /** Always open beside the list, on a PC. */
  panel: boolean;
  open: boolean;
  /** Filled in from this one, to add it again. */
  again: TripItem | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onAdd: AddItem;
  onClose: () => void;
}) {
  /** Its foreign amount, while the budget still uses that money. */
  const againForeign = again?.foreign?.currency === trip.currency ? again?.foreign : undefined;
  const [text, setText] = useState(
    again ? `${again.items} ${againForeign?.amount ?? again.amount}` : ''
  );
  const [type, setType] = useState<TripType | null>(again?.type ?? null);
  const [date, setDate] = useState(today);
  /** Whether amounts are typed in the trip's foreign money. */
  const [isForeign, setIsForeign] = useState(!again || againForeign !== undefined);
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
    <AddFrame name={trip.name} panel={panel} open={open} onClose={onClose}>
      <form
        onSubmit={add}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
        aria-label="Add Spending"
        className="space-y-2.5"
      >
        <div className="flex gap-2">
          <input
            type="text"
            ref={inputRef}
            data-add-box={panel || undefined}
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
    </AddFrame>
  );
}

/** Changes one thing that was bought. */
function ItemForm({
  item,
  sharers,
  payers,
  ui,
  onSend,
  onAgain,
  onClose,
}: {
  item: TripItem;
  /** Who can have paid. */
  payers: TripPerson[];
  /** Who can share it, or nobody when the cost isn't split. */
  sharers: Sharer[];
  ui: Look;
  onSend: SendTrip;
  /** Left out once it has ended. */
  onAgain?: () => void;
  onClose: () => void;
}) {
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

  const save = () =>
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

  return (
    <EditForm
      name={item.items}
      items={items}
      onItems={setItems}
      amount={amount}
      onAmount={setAmount}
      amountLabel={foreign ? `Amount in ${foreign.currency}` : undefined}
      date={date}
      onDate={setDate}
      dateRequired
      ui={ui}
      busy={busy}
      error={error}
      onSave={save}
      onAgain={onAgain}
      onClose={onClose}
      fields={
        <>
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
        </>
      }
      extra={
        <>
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
        </>
      }
    />
  );
}

/** Everything bought, the newest day first. */
function Spending({
  trip,
  people,
  canEdit,
  addedId,
  openId,
  onOpen: setOpenId,
  ui,
  formatDay,
  onSend,
  onRemove,
  onAgain,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  canEdit: boolean;
  /** Just added, which beats like a heart for a moment. */
  addedId: string | null;
  /** The one being changed. */
  openId: string | null;
  onOpen: (id: string | null) => void;
  ui: ListLook;
  formatDay: (iso: string) => string;
  onSend: SendTrip;
  onRemove: (item: TripItem) => void;
  /** Left out once it has ended. */
  onAgain?: (item: TripItem) => void;
}) {
  const wide = useWide();
  const [search, setSearch] = useState('');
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

  const asked = search.trim().toLowerCase();
  const found = asked
    ? trip.items.filter((item) =>
        [
          item.items,
          item.amount,
          item.foreign?.amount,
          item.date,
          formatDay(item.date),
          formatTripDate(item.date),
          TRIP_TYPE_INFO[item.type].label,
          nameOf(item.by),
        ].some((part) =>
          String(part ?? '')
            .toLowerCase()
            .includes(asked)
        )
      )
    : trip.items;
  const days = [...new Set(found.map((item) => item.date))].sort().reverse();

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
      {trip.items.length > 0 && (
        <div className="flex">
          <SearchBox value={search} onChange={setSearch} ui={ui} />
        </div>
      )}
      {asked && (
        <FoundBar
          count={found.length}
          total={round(found.reduce((sum, item) => sum + item.amount, 0))}
        />
      )}
      {days.map((day) => {
        const items = found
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
                wide ? 'border-t border-ui-100' : `overflow-hidden ${cardClass}`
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
                    <strong className="shrink-0 text-sm leading-5 tabular-nums text-ui-900">
                      {item.amount.toLocaleString()}
                    </strong>
                  </>
                );
                const rowClass =
                  'flex min-w-0 flex-1 items-start justify-between gap-3 py-0.5 text-left';
                return (
                  <li
                    key={item.id}
                    id={`item-${item.id}`}
                    className={`flex items-start gap-2 pl-3 pr-2.5 ${
                      openId === item.id ? `${ui.activeBgSoft} py-2.5` : 'py-1.5'
                    } ${addedId === item.id ? `heartbeat ${ui.beat}` : ''}`}
                  >
                    {openId === item.id ? (
                      <ItemForm
                        item={item}
                        payers={people.filter(
                          (person) => trip.members.includes(person.id) || person.id === item.by
                        )}
                        sharers={sharers}
                        ui={ui}
                        onSend={onSend}
                        onAgain={
                          onAgain &&
                          (() => {
                            setOpenId(null);
                            setSearch('');
                            onAgain(item);
                          })
                        }
                        onClose={() => setOpenId(null)}
                      />
                    ) : canEdit ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Change ${item.items}, ${item.amount.toLocaleString()}`}
                          onClick={() => setOpenId(item.id)}
                          className={rowClass}
                        >
                          {row}
                          <Pencil className="mt-[3px] hidden h-3.5 w-3.5 shrink-0 text-ui-400 sm:block" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.items}`}
                          onClick={() => onRemove(item)}
                          className={rowBinClass}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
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
  trip: saved,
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
  ui: ListLook;
  formatMonth: (monthKey: string) => string;
  formatDay: (iso: string) => string;
  /** Left out without a connection. */
  onOpenSettings?: () => void;
}) {
  const wide = useWide();
  const { send } = trips;
  const canEdit = trips.canRecord && !isOffline;
  const [view, setView] = useState<'spending' | 'summary'>('spending');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** Changes each time one is added again, so the add box starts from it. */
  const [again, setAgain] = useState<{ item: TripItem; count: number } | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Deleted here, so it goes before the server answers. */
  const [goneIds, setGoneIds] = useState<string[]>([]);
  const [deleted, setDeleted] = useState<TripItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deletingRef = useRef<Promise<string | null>>(Promise.resolve(null));
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    []
  );
  const trip = { ...saved, items: saved.items.filter(({ id }) => !goneIds.includes(id)) };
  const canAdd = trips.canRecord && !trip.end;

  const putBack = (id: string) => setGoneIds((ids) => ids.filter((other) => other !== id));
  const removeItem = async (item: TripItem) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setError(null);
    setGoneIds((ids) => [...ids, item.id]);
    setDeleted(item);
    undoTimer.current = setTimeout(() => setDeleted(null), UNDO_MS);
    const request = send({ id: trip.id, item_id: item.id, action: 'remove_item' });
    deletingRef.current = request;
    const problem = await request;
    if (!problem) return;
    putBack(item.id);
    setDeleted((current) => (current?.id === item.id ? null : current));
    setError(`${item.items} was put back. ${problem}`);
  };
  const undoRemove = async () => {
    if (!deleted) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setDeleted(null);
    // Putting it back before the delete lands would lose it.
    if (await deletingRef.current) return;
    const { id, foreign, ...item } = deleted;
    const problem = await send({
      ...item,
      ...foreign,
      action: 'restore_item',
      id: trip.id,
      item_id: id,
    });
    if (problem) setError(`Could not undo. ${problem}`);
    else putBack(id);
  };

  const openAdd = (item?: TripItem) => {
    // Shown before the cursor goes in, as iPhones only open the keyboard then.
    flushSync(() => {
      if (item) setAgain((last) => ({ item, count: (last?.count ?? 0) + 1 }));
      setAdding(true);
    });
    const box = inputRef.current;
    box?.focus();
    if (item) box?.setSelectionRange(item.items.length + 1, box.value.length);
  };

  const summary = (
    <Summary
      trip={trip}
      today={today}
      ui={ui}
      formatMonth={formatMonth}
      onOpenSettings={onOpenSettings}
    />
  );
  const add = canAdd && (
    <AddSpending
      key={again?.count ?? 0}
      again={again?.item ?? null}
      trip={trip}
      today={today}
      ui={ui}
      panel={wide}
      open={adding}
      inputRef={inputRef}
      onAdd={async (itemId, shown, details) => {
        const problem = await trips.add(trip.id, itemId, shown, details);
        if (problem) return problem;
        setAdding(false);
        setAddedId(itemId);
        setTimeout(
          () => setAddedId((current) => (current === itemId ? null : current)),
          HEARTBEAT_MS
        );
        revealRow(`item-${itemId}`, { fromTop: true });
        return null;
      }}
      onClose={() => setAdding(false)}
    />
  );
  const spending = (
    <Spending
      trip={trip}
      people={people}
      canEdit={canEdit}
      addedId={addedId}
      openId={openId}
      onOpen={setOpenId}
      ui={ui}
      formatDay={formatDay}
      onSend={(body) => send({ id: trip.id, ...body })}
      onRemove={removeItem}
      onAgain={canAdd ? openAdd : undefined}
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
  const editing = trip.items.some(({ id }) => id === openId);
  const shownView = trip.items.length > 0 ? view : 'spending';
  return (
    <main className="flex-1 space-y-3 px-3 pt-3">
      <Problem text={error} />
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
          {trip.items.length > 0 && (
            <Choice
              label="Show"
              options={[
                ['spending', 'Spending'],
                ['summary', 'Summary'],
              ]}
              value={shownView}
              onPick={(next) => {
                setOpenId(null);
                setView(next);
              }}
            />
          )}
          {waiting}
          {shownView === 'spending' ? (
            spending
          ) : (
            <>
              {settle}
              {breakdown}
            </>
          )}
        </div>
      )}
      {!wide && add}
      {!wide && canAdd && shownView === 'spending' && !editing && (
        <AddButton ui={ui} onClick={() => openAdd()} />
      )}
      {deleted && <UndoBar name={deleted.items} ui={ui} onUndo={undoRemove} />}
    </main>
  );
}
