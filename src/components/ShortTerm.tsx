'use client';

import { figure, figureOf, round } from '@/lib/money';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeftRight, Banknote, Check, Pencil, Plus, Settings, Trash2 } from 'lucide-react';
import PendingEntries from '@/components/PendingEntries';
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
import MoneyIn, { AddMoney, MoneyForm, putters, Tiles } from '@/components/MoneyIn';
import CategoryIcon, { IconBox } from '@/components/CategoryIcon';
import { CategoryPills, CategorySelect, LimitHint } from '@/components/CategoryPicker';
import NamePill from '@/components/NamePill';
import Rearrange, { dragClass } from '@/components/Rearrange';
import SettleUp from '@/components/SettleUp';
import SwipeRow, { SwipeHint, useRowButtons } from '@/components/SwipeRow';
import TripReport from '@/components/TripReport';
import {
  cardClass,
  fieldClass,
  labelClass,
  mainButton,
  Problem,
  type Look,
} from '@/components/TripForm';
import WhereItWent from '@/components/WhereItWent';
import { CATEGORY_COLORS, categoryOf, choicesFor, limitOf, type Category } from '@/lib/categories';
import type { ReportThemeKey } from '@/lib/report-themes';
import { lastFirst, rearrange } from '@/lib/rearrange';
import { HEARTBEAT_MS, revealRow } from '@/lib/reveal';
import { withStaple } from '@/lib/staples';
import { learnCategories, suggestCategory } from '@/lib/suggest-category';
import { parseSmartLine } from '@/lib/supabase';
import {
  budgetOf,
  hasMoneyIn,
  onlineMoney,
  overspends,
  planOf,
  shareMoney,
} from '@/lib/trip-money';
import { sharersOf, type Sharer } from '@/lib/trip-settle';
import {
  convert,
  daysBetween,
  formatTripDate,
  formatTripDates,
  HOME_CURRENCY,
  sumTrip,
  type TripItem,
  type TripMoney,
  type TripPerson,
  type TripWithItems,
} from '@/lib/trip-types';
import type { SendTrip, Trips } from '@/lib/use-trips';
import { useWide } from '@/lib/use-wide';

type ListLook = Look & { activeBgSoft: string; beat: string; toggleOn: string };
/** What was just deleted. */
interface Deleted {
  id: string;
  name: string;
}
/** How long a delete can be undone. */
const UNDO_MS = 5000;

/** What it came to against its budget. */
function Summary({
  trip,
  today,
  ui,
  formatMonth,
  brief = false,
  onOpenSettings,
}: {
  trip: TripWithItems;
  today: string;
  ui: Look;
  formatMonth: (monthKey: string) => string;
  /** Only when it was, above a report with the figures. */
  brief?: boolean;
  /** Left out without a connection. */
  onOpenSettings?: () => void;
}) {
  const { spent, types, months } = sumTrip(trip);
  const budget = budgetOf(trip);
  const left = round((budget ?? 0) - spent);
  const leftLabel = left < 0 ? 'Over' : 'Left';
  const held = round(onlineMoney(trip).reduce((sum, one) => sum + one.held, 0));
  const available = hasMoneyIn(trip) && (
    <Tiles
      label="Real Money"
      tiles={[
        ['Online Now', held],
        ['Cash Now', shareMoney(trip).cash.left],
        // Nothing more comes once it has ended, or without a limit.
        ...(budget !== null && !trip.end
          ? [['Still to Come', planOf(trip).rest] as [string, number]]
          : []),
      ]}
    />
  );
  const full = Math.max(budget ?? 0, spent, 1);
  const day = daysBetween(trip.start, trip.end ?? today);
  const wide = useWide();
  const when = trip.end
    ? `${formatTripDates(trip.start, trip.end)} · ${day} ${day === 1 ? 'day' : 'days'}`
    : day > 0
      ? `Since ${formatTripDate(trip.start)} · Day ${day}`
      : `Starts ${formatTripDate(trip.start)}`;
  const bar = (
    <div className="mt-1 flex h-2.5 gap-px overflow-hidden rounded-full bg-ui-200">
      {types.map(({ category, amount }) => (
        <span
          key={category?.id ?? ''}
          className={category ? CATEGORY_COLORS[category.color].bar : 'bg-ui-300'}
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
          <dd className="text-sm font-bold tabular-nums text-ui-900">{figure(amount)}</dd>
        </div>
      ))}
    </dl>
  );
  // Its name is at the top of the screen.
  const heading = (
    <div className="flex items-center justify-between gap-3">
      <h2 className="min-w-0 flex-1 text-[13px] font-semibold text-ui-700">{when}</h2>
      {trip.end ? (
        <span className="shrink-0 rounded-full bg-ui-100 px-2.5 py-0.5 text-[11px] font-semibold text-ui-600">
          Ended
        </span>
      ) : (
        <span className="shrink-0 text-xs text-ui-600">
          {budget === null && 'Spent '}
          <strong className="text-2xl font-extrabold tabular-nums text-ui-900">
            {figure(budget ?? spent)}
          </strong>
        </span>
      )}
      {onOpenSettings && (
        <button
          type="button"
          aria-label="Budget Settings"
          title="Budget Settings"
          onClick={onOpenSettings}
          className="-my-2 -ml-2 -mr-2.5 shrink-0 p-2.5 text-ui-500 hover:text-ui-700"
        >
          <Settings className="h-[18px] w-[18px]" />
        </button>
      )}
    </div>
  );
  if (brief) {
    return (
      <section aria-label={trip.name} className={`px-4 py-2.5 ${cardClass}`}>
        {heading}
      </section>
    );
  }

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
                {budget === null ? 'No Budget' : figure(budget)}
              </p>
              <p className={noteClass}>{when}</p>
            </div>
            <div>
              <p className={noteClass}>Spent</p>
              <p className={`${bigClass} text-ui-900`}>{figure(spent)}</p>
              {day > 0 && spent > 0 && (
                <p className={`${noteClass} tabular-nums`}>
                  {figure(Math.round(spent / day))} a day
                </p>
              )}
            </div>
            {budget !== null && (
              <div>
                <p className={noteClass}>{leftLabel}</p>
                <p
                  className={`${bigClass} ${
                    left < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {figure(Math.abs(left))}
                </p>
              </div>
            )}
          </div>
          {onOpenSettings && (
            <div className="-my-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenSettings}
                className={`py-1.5 text-xs font-semibold ${ui.activeText}`}
              >
                Budget Settings
              </button>
            </div>
          )}
        </div>
        <div className="mt-2">{bar}</div>
        {available}
        {byMonth}
      </section>
    );
  }

  return (
    <section aria-label={trip.name} className={`p-4 ${cardClass}`}>
      {heading}
      {trip.end && budget !== null && (
        <p className="text-xs text-ui-500">Budget {figure(budget)}</p>
      )}
      {(budget !== null || trip.end) && (
        <div className="mt-1.5 flex items-baseline justify-between gap-3 text-xs text-ui-600">
          <span>
            Spent{' '}
            <strong className="text-lg font-extrabold tabular-nums text-ui-900">
              {figure(spent)}
            </strong>
          </span>
          {budget !== null && (
            <span>
              {leftLabel}{' '}
              <strong
                className={`text-lg font-extrabold tabular-nums ${
                  left < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {figure(Math.abs(left))}
              </strong>
            </span>
          )}
        </div>
      )}
      {bar}
      {available}
      {byMonth}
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
  people,
  myId,
  today,
  ui,
  panel,
  open,
  again,
  inputRef,
  onAdd,
  onAddMoney,
  onClose: closeBox,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  myId: string;
  today: string;
  ui: Look;
  /** Always open beside the list, on a PC. */
  panel: boolean;
  open: boolean;
  /** Filled in from this one, to add it again. */
  again: TripItem | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onAdd: AddItem;
  onAddMoney: (money: Omit<TripMoney, 'added'>) => Promise<string | null>;
  onClose: () => void;
}) {
  /** Its foreign amount, while the budget still uses that money. */
  const againForeign = again?.foreign?.currency === trip.currency ? again?.foreign : undefined;
  const [kind, setKind] = useState<'spending' | 'money'>('spending');
  const onClose = () => {
    setKind('spending');
    closeBox();
  };
  const [text, setText] = useState(
    again ? `${again.items} ${againForeign?.amount ?? again.amount}` : ''
  );
  /** The one they chose, or null to go by what is typed. */
  const [picked, setPicked] = useState<string | null>(again?.type ?? null);
  /** What the last one was for, or the only one there is. */
  const [before, setBefore] = useState<string | null>(() => {
    const choices = choicesFor(trip.categories);
    return choices.length === 1 ? choices[0].id : null;
  });
  const learned = useMemo(
    () => learnCategories([...trip.items].sort((a, b) => a.added.localeCompare(b.added))),
    [trip.items]
  );
  const type =
    picked ??
    suggestCategory(parseSmartLine(text)?.items ?? text, learned, trip.categories) ??
    before;
  const [date, setDate] = useState(today);
  /** Only asked when people put cash in. */
  const asksCash = hasMoneyIn(trip);
  const [isCash, setIsCash] = useState(again?.cash === true);
  /** Whether amounts are typed in the trip's foreign money. */
  const [isForeign, setIsForeign] = useState(!again || againForeign !== undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { currency, rate } = isForeign ? trip : { currency: null, rate: null };
  const typed = currency ? parseSmartLine(text) : null;
  const typedAmount = parseSmartLine(text)?.amount ?? 0;
  const adding = currency && rate ? convert(typedAmount, rate) : typedAmount;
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
      {
        ...parsed,
        type,
        date,
        ...(currency ? { currency, rate } : {}),
        ...(asksCash ? { cash: isCash } : {}),
      }
    );
    setBusy(false);
    setError(problem);
    if (problem) return;
    idRef.current = null;
    setText('');
    setBefore(type);
    setPicked(null);
    setIsCash(false);
  };

  return (
    <AddFrame name={trip.name} panel={panel} open={open} onClose={onClose}>
      <div
        className="space-y-3"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <Choice
          label="What to Add"
          options={[
            ['spending', 'Spending'],
            ['money', 'Money In'],
          ]}
          value={kind}
          onPick={setKind}
        />
        {kind === 'money' ? (
          <AddMoney
            trip={trip}
            people={people}
            myId={myId}
            today={today}
            ui={ui}
            onAdd={async (money) => {
              const problem = await onAddMoney(money);
              // On a PC the box stays open, ready for the next person's.
              if (!problem && !panel) setKind('spending');
              return problem;
            }}
          />
        ) : (
          <form onSubmit={add} aria-label="Add Spending" className="space-y-2.5">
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
            {trip.pinned.length > 0 && (
              <div
                role="group"
                aria-label="Pinned Items"
                className={`flex items-center gap-1.5 ${panel ? 'flex-wrap' : 'overflow-x-auto pb-1'}`}
              >
                {trip.pinned.map((staple) => (
                  <button
                    key={staple}
                    type="button"
                    onClick={() => {
                      setText(withStaple(text, staple));
                      idRef.current = null;
                      inputRef.current?.focus();
                    }}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${ui.chip}`}
                  >
                    + {staple}
                  </button>
                ))}
              </div>
            )}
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
                        isForeign === (index === 0)
                          ? 'bg-ui-0 text-ui-900 shadow-sm'
                          : 'text-ui-600'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
                {typed && rate && (
                  <span className="text-xs font-semibold tabular-nums text-ui-700">
                    = {figure(convert(typed.amount, rate))} {HOME_CURRENCY}
                  </span>
                )}
              </div>
            )}
            <CategoryPills
              categories={trip.categories}
              value={type}
              onChange={(next) => {
                setPicked(next);
                setError(null);
              }}
            />
            <LimitHint
              categories={trip.categories}
              value={type}
              items={trip.items}
              amount={adding}
            />
            {asksCash && (
              <div role="group" aria-label="Paid With" className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`mr-1 ${labelClass}`}>Paid With</span>
                  {[false, true].map((cash) => (
                    <button
                      key={String(cash)}
                      type="button"
                      aria-pressed={isCash === cash}
                      onClick={() => {
                        setIsCash(cash);
                        idRef.current = null;
                      }}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                        isCash === cash
                          ? 'border-ui-900 bg-ui-900 text-ui-0'
                          : 'border-ui-300 bg-ui-0 text-ui-700'
                      }`}
                    >
                      {cash ? 'Cash' : 'Online'}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-ui-600">
                  {isCash
                    ? 'Comes out of the cash.'
                    : `Card or transfer. Counts as money in from ${people.find(({ id }) => id === myId)?.name ?? 'you'}.`}
                </p>
              </div>
            )}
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
        )}
      </div>
    </AddFrame>
  );
}

/** Changes one thing that was bought. */
function ItemForm({
  item,
  categories,
  sharers,
  payers,
  asksCash,
  ui,
  onSend,
  onDelete,
  onAgain,
  onClose,
}: {
  item: TripItem;
  categories: Category[];
  /** Who can have paid. */
  payers: TripPerson[];
  /** Only asked when people put cash in. */
  asksCash: boolean;
  /** Who can share it, or nobody when the cost isn't split. */
  sharers: Sharer[];
  ui: Look;
  onSend: SendTrip;
  onDelete: () => void;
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
  const [isCash, setIsCash] = useState(item.cash === true);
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
      ...(asksCash ? { cash: isCash } : {}),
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
      onDelete={onDelete}
      onClose={onClose}
      fields={
        <>
          <CategorySelect
            categories={categories}
            value={type}
            focusBorder={ui.focusBorder}
            onChange={(next) => next && setType(next)}
          />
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
          {asksCash && (
            <label className={`col-span-2 ${labelClass}`}>
              Paid With
              <select
                value={isCash ? 'cash' : 'online'}
                onChange={(e) => setIsCash(e.target.value === 'cash')}
                className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
              >
                <option value="online">Online</option>
                <option value="cash">Cash</option>
              </select>
            </label>
          )}
        </>
      }
      extra={
        <>
          {foreign && (
            <p className="text-[11px] text-ui-500">
              {figure(convert(Number(amount) || 0, foreign.rate))} {HOME_CURRENCY} at {foreign.rate}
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

/** Whether it came out of the cash, or was paid by card or transfer. */
function PaidPill({ isCash }: { isCash: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-full px-1.5 text-[10px] font-semibold leading-4 ${
        isCash
          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
          : 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200'
      }`}
    >
      {isCash ? 'Cash' : 'Online'}
    </span>
  );
}

const rowClass = 'flex min-w-0 flex-1 items-center justify-between gap-2.5 py-0.5 text-left';

/** Money put in, among what was bought that day. */
function MoneyRow({
  money,
  name,
  toName,
  from,
  canEdit,
  isOpen,
  isNew,
  ui,
  onOpen,
  onSend,
  onRemove,
}: {
  money: TripMoney;
  /** Who it is from. */
  name: string;
  /** Who it was sent to online. Left out for cash. */
  toName?: string;
  /** Who it can be from. */
  from: TripPerson[];
  canEdit: boolean;
  isOpen: boolean;
  isNew: boolean;
  ui: ListLook;
  onOpen: (id: string | null) => void;
  onSend: SendTrip;
  onRemove: () => void;
}) {
  const buttons = useRowButtons();
  const amount = figure(money.amount);
  const title = toName ? 'Transfer' : 'Money In';
  const who = toName ? `${name} to ${toName}` : `From ${name}`;
  const label = `${title} from ${name}${toName ? ` to ${toName}` : ''}`;
  const row = (
    <>
      <IconBox
        Icon={toName ? ArrowLeftRight : Banknote}
        className="bg-emerald-200 text-emerald-800 dark:bg-emerald-800 dark:text-emerald-100"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ui-900">{title}</span>
        <span className="flex items-center gap-1.5 text-[11px] text-ui-600">
          <span className="min-w-0 break-words">{who}</span>
          <PaidPill isCash={!toName} />
        </span>
      </span>
      <strong className="shrink-0 text-sm leading-5 tabular-nums text-emerald-700 dark:text-emerald-400">
        +{amount}
      </strong>
    </>
  );
  return (
    <li
      id={`item-${money.id}`}
      data-row={money.id}
      className={`relative overflow-hidden ${dragClass} pl-3 pr-2.5 ${
        isOpen ? `${ui.activeBgSoft} py-2.5` : 'bg-emerald-50 py-1.5 dark:bg-emerald-950/40'
      } ${isNew ? `heartbeat ${ui.beat}` : ''}`}
    >
      <SwipeRow
        name={label}
        enabled={canEdit && !isOpen}
        onDelete={onRemove}
        className="flex items-center gap-2"
      >
        {isOpen ? (
          <MoneyForm
            money={money}
            from={from}
            ui={ui}
            onSend={onSend}
            onDelete={onRemove}
            onClose={() => onOpen(null)}
          />
        ) : canEdit ? (
          <>
            <button
              type="button"
              aria-label={`Change ${label}, ${amount}`}
              onClick={() => onOpen(money.id)}
              className={rowClass}
            >
              {row}
              <Pencil className="hidden h-3.5 w-3.5 shrink-0 text-ui-400 sm:block" />
            </button>
            {buttons && (
              <button
                type="button"
                aria-label={`Delete ${label}`}
                onClick={onRemove}
                className={rowBinClass}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        ) : (
          <div className={rowClass}>{row}</div>
        )}
      </SwipeRow>
    </li>
  );
}

/** Everything bought and all money put in, the newest day first. */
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
  onRemoveMoney,
  onArrange,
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
  onRemoveMoney: (money: TripMoney) => void;
  /** Puts a day's rows in this order. */
  onArrange: (day: string, ids: string[]) => void;
  /** Left out once it has ended. */
  onAgain?: (item: TripItem) => void;
}) {
  const buttons = useRowButtons();
  const wide = useWide();
  const [search, setSearch] = useState('');
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name;
  /** Whoever paid for the most isn't named on every row. Two with as many both are. */
  const mainPayer = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { by } of trip.items) counts.set(by, (counts.get(by) ?? 0) + 1);
    const [first, second] = [...counts].sort(([, a], [, b]) => b - a);
    return first && first[1] >= 3 && first[1] > (second?.[1] ?? 0) ? first[0] : null;
  }, [trip.items]);
  // Money given is shared by percent instead.
  const sharers = trip.split === 'none' || hasMoneyIn(trip) ? [] : sharersOf(trip, people);
  /** Such as "Kudey only", when not everyone shares it. */
  const sharedBy = (item: TripItem) => {
    const some = sharers.filter(({ ids }) => ids.some((id) => item.for?.includes(id)));
    return some.length > 0 && some.length < sharers.length
      ? `For ${some.map(({ name }) => name).join(', ')}`
      : '';
  };
  const over = new Map(overspends(trip).map(({ id, amount }) => [id, amount]));
  // Another year than the budget began in is written out.
  const year = trip.start.slice(0, 4);

  const asked = search.trim().toLowerCase();
  const matches = (parts: Array<string | number | undefined>) =>
    parts.some((part) =>
      String(part ?? '')
        .toLowerCase()
        .includes(asked)
    );
  const datesOf = (date: string) => [date, formatDay(date), formatTripDate(date)];
  const found = asked
    ? trip.items.filter((item) =>
        matches([
          item.items,
          item.amount,
          item.foreign?.amount,
          ...datesOf(item.date),
          categoryOf(trip.categories, item.type).name,
          nameOf(item.by),
          hasMoneyIn(trip) ? (item.cash ? 'Cash' : 'Online') : '',
        ])
      )
    : trip.items;
  const foundMoney = asked
    ? trip.money.filter(({ amount, date, by, to }) =>
        matches([
          to ? 'Transfer' : 'Money In',
          to ? 'Online' : 'Cash',
          amount,
          ...datesOf(date),
          nameOf(by),
          to && nameOf(to),
        ])
      )
    : trip.money;
  // What was searched for is shown in full.
  const namesOthers = mainPayer !== null && trip.members.length > 1 && !asked;
  const days = [...new Set([...found, ...foundMoney].map(({ date }) => date))].sort().reverse();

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
      {trip.items.length + trip.money.length > 0 && (
        <div className="flex">
          <SearchBox value={search} onChange={setSearch} ui={ui} />
        </div>
      )}
      {asked && (
        <FoundBar
          count={found.length + foundMoney.length}
          total={round(found.reduce((sum, item) => sum + item.amount, 0))}
          note={
            foundMoney.length > 0
              ? `, ${figure(round(foundMoney.reduce((sum, { amount }) => sum + amount, 0)))} put in`
              : ''
          }
        />
      )}
      {canEdit && days.length > 0 && <SwipeHint>Swipe an item left to delete it</SwipeHint>}
      {namesOthers && found.length > 0 && (
        <p className="px-1.5 text-[11px] text-ui-500">
          Paid by {nameOf(mainPayer) ?? 'someone removed'} unless shown
        </p>
      )}
      {days.map((day) => {
        const items = found.filter((item) => item.date === day);
        const rows = [
          ...items.map((item) => ({ id: item.id, item, money: null, added: item.added })),
          ...foundMoney
            .filter(({ date }) => date === day)
            .map((money) => ({ id: money.id, item: null, money, added: money.added })),
        ].sort(lastFirst);
        const total = items.reduce((sum, item) => sum + item.amount, 0);
        return (
          <section key={day} aria-label={formatDay(day)}>
            <div className="flex justify-between px-1.5 pb-1 text-xs font-bold text-ui-700">
              <h3>
                {formatDay(day)}
                {!day.startsWith(year) && `, ${day.slice(0, 4)}`}
              </h3>
              {items.length > 1 && <span className="tabular-nums">{figure(round(total))}</span>}
            </div>
            <Rearrange
              // Found rows may be only some of the day's.
              enabled={canEdit && !asked && !openId && rows.length > 1}
              onOrder={(ids) => onArrange(day, ids)}
              className={`divide-y divide-ui-100 ${
                wide ? 'border-t border-ui-100' : `overflow-hidden ${cardClass}`
              }`}
            >
              {rows.map(({ item, money }) => {
                if (!item) {
                  return (
                    <MoneyRow
                      key={money.id}
                      money={money}
                      name={nameOf(money.by) ?? 'Someone Removed'}
                      toName={money.to && (nameOf(money.to) ?? 'Someone Removed')}
                      from={putters(trip, people)}
                      canEdit={canEdit}
                      isOpen={openId === money.id}
                      isNew={addedId === money.id}
                      ui={ui}
                      onOpen={setOpenId}
                      onSend={onSend}
                      onRemove={() => onRemoveMoney(money)}
                    />
                  );
                }
                const row = (
                  <>
                    <CategoryIcon named category={categoryOf(trip.categories, item.type)} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm text-ui-900">{item.items}</span>
                      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ui-500 empty:hidden">
                        {trip.members.length > 1 && !(namesOthers && item.by === mainPayer) && (
                          <NamePill small person={people.find(({ id }) => id === item.by)} />
                        )}
                        {[
                          item.foreign && `${figure(item.foreign.amount)} ${item.foreign.currency}`,
                          sharedBy(item),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        {hasMoneyIn(trip) && <PaidPill isCash={item.cash === true} />}
                      </span>
                      {over.has(item.id) && (
                        <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          {figureOf(over.get(item.id))} more than the cash left
                        </span>
                      )}
                    </span>
                    <strong className="shrink-0 text-sm leading-5 tabular-nums text-ui-900">
                      {figure(item.amount)}
                    </strong>
                  </>
                );
                return (
                  <li
                    key={item.id}
                    id={`item-${item.id}`}
                    data-row={item.id}
                    className={`relative overflow-hidden ${dragClass} pl-3 pr-2.5 ${
                      openId === item.id ? `${ui.activeBgSoft} py-2.5` : 'py-1.5'
                    } ${addedId === item.id ? `heartbeat ${ui.beat}` : ''}`}
                  >
                    <SwipeRow
                      name={item.items}
                      enabled={canEdit && openId !== item.id}
                      onDelete={() => onRemove(item)}
                      className="flex items-center gap-2"
                    >
                      {openId === item.id ? (
                        <ItemForm
                          item={item}
                          categories={trip.categories}
                          payers={people.filter(
                            (person) => trip.members.includes(person.id) || person.id === item.by
                          )}
                          sharers={sharers}
                          asksCash={hasMoneyIn(trip)}
                          ui={ui}
                          onSend={onSend}
                          onDelete={() => onRemove(item)}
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
                            aria-label={`Change ${item.items}, ${figure(item.amount)}`}
                            onClick={() => setOpenId(item.id)}
                            className={rowClass}
                          >
                            {row}
                            <Pencil className="hidden h-3.5 w-3.5 shrink-0 text-ui-400 sm:block" />
                          </button>
                          {buttons && (
                            <button
                              type="button"
                              aria-label={`Delete ${item.items}`}
                              onClick={() => onRemove(item)}
                              className={rowBinClass}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <div className={rowClass}>{row}</div>
                      )}
                    </SwipeRow>
                  </li>
                );
              })}
            </Rearrange>
          </section>
        );
      })}
    </div>
  );
}

/** What it went on, and who paid. */
function Breakdown({ trip, people }: { trip: TripWithItems; people: TripPerson[] }) {
  const { types, people: paid } = sumTrip(trip);
  if (types.length === 0 && !trip.categories.some(limitOf)) return null;
  return (
    <>
      <section aria-label="Where It Went" className={`p-4 ${cardClass}`}>
        <h2 className="text-sm font-bold text-ui-700">Where It Went</h2>
        <WhereItWent items={trip.items} categories={trip.categories} />
      </section>
      {trip.members.length > 1 && (
        <section aria-label="Who Paid" className={`p-4 ${cardClass}`}>
          <h2 className="text-sm font-bold text-ui-700">Who Paid</h2>
          <ul className="mt-2 space-y-1.5">
            {paid.map(([id, amount]) => (
              <li key={id} className="flex items-center justify-between gap-3">
                <NamePill person={people.find((person) => person.id === id)} />
                <strong className="text-sm tabular-nums text-ui-900">{figure(amount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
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
  onSelectTheme,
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
  onSelectTheme: (key: ReportThemeKey) => void;
  ui: ListLook;
  formatMonth: (monthKey: string) => string;
  formatDay: (iso: string) => string;
  /** Left out without a connection. */
  onOpenSettings?: () => void;
}) {
  const wide = useWide();
  const { send } = trips;
  const canChange = saved.my_role !== 'viewer';
  const canEdit = canChange && !isOffline;
  /** Once it has ended, its report comes first. */
  const [view, setView] = useState<'spending' | 'summary' | 'report'>(
    saved.end ? 'report' : 'spending'
  );
  const isEnded = Boolean(saved.end);
  const wasEndedRef = useRef(isEnded);
  useEffect(() => {
    if (wasEndedRef.current === isEnded) return;
    wasEndedRef.current = isEnded;
    setView(isEnded ? 'report' : 'spending');
  }, [isEnded]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** Changes each time one is added again, so the add box starts from it. */
  const [again, setAgain] = useState<{ item: TripItem; count: number } | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Deleted here, so it goes before the server answers. */
  const [goneIds, setGoneIds] = useState<string[]>([]);
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** New places of what was dragged, until they are saved. */
  const [placed, setPlaced] = useState<Map<string, string>>(new Map());
  const arrangingRef = useRef<Promise<unknown>>(Promise.resolve());
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deletingRef = useRef<Promise<string | null>>(Promise.resolve(null));
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    []
  );
  // Once it is gone from what is saved it shows again if it is put back.
  useEffect(() => {
    const isSaved = (id: string) => [...saved.items, ...saved.money].some((row) => row.id === id);
    setGoneIds((ids) => (ids.every(isSaved) ? ids : ids.filter(isSaved)));
  }, [saved]);
  const here = <T extends { id: string; added: string }>(rows: T[]) =>
    rows
      .filter(({ id }) => !goneIds.includes(id))
      .map((row) => ({ ...row, added: placed.get(row.id) ?? row.added }));
  const trip = { ...saved, items: here(saved.items), money: here(saved.money) };
  const canAdd = canChange && !trip.end;

  const putBack = (id: string) => setGoneIds((ids) => ids.filter((other) => other !== id));
  const remove = async (gone: Deleted, body: Record<string, unknown>) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setError(null);
    setGoneIds((ids) => [...ids, gone.id]);
    setDeleted(gone);
    undoTimer.current = setTimeout(() => setDeleted(null), UNDO_MS);
    const request = send({ id: trip.id, ...body });
    deletingRef.current = request;
    const problem = await request;
    if (!problem) return;
    putBack(gone.id);
    setDeleted((current) => (current?.id === gone.id ? null : current));
    setError(`${gone.name} was put back. ${problem}`);
  };
  const removeItem = ({ id, items }: TripItem) =>
    remove({ id, name: items }, { action: 'remove_item', item_id: id });
  const removeMoney = ({ id, to }: TripMoney) =>
    remove({ id, name: to ? 'Transfer' : 'Money In' }, { action: 'remove_money', money_id: id });
  const arrange = (day: string, ids: string[]) => {
    const rows = [...trip.items, ...trip.money].filter(({ date }) => date === day);
    const next = new Map([...placed, ...rearrange(rows, ids)]);
    setPlaced(next);
    setError(null);
    // One at a time, so the last one asked for is the one kept.
    const saving = arrangingRef.current.then(async () => {
      const problem = await send({ id: trip.id, action: 'arrange', date: day, order: ids });
      if (problem) setError(problem);
      if (arrangingRef.current === saving) setPlaced(new Map());
    });
    arrangingRef.current = saving;
  };
  const undoRemove = async () => {
    if (!deleted) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setDeleted(null);
    // Putting it back before the delete lands would lose it.
    if (await deletingRef.current) return;
    const problem = await send({
      id: trip.id,
      action: 'restore_deleted',
      deleted_id: deleted.id,
    });
    if (problem) setError(`Could not undo. ${problem}`);
    else putBack(deleted.id);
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

  const renderSummary = (brief = false) => (
    <Summary
      brief={brief}
      trip={trip}
      today={today}
      ui={ui}
      formatMonth={formatMonth}
      onOpenSettings={onOpenSettings}
    />
  );
  const showAdded = (id: string) => {
    setAdding(false);
    setAddedId(id);
    setTimeout(() => setAddedId((current) => (current === id ? null : current)), HEARTBEAT_MS);
    revealRow(`item-${id}`, { fromTop: true });
  };
  const add = canAdd && (
    <AddSpending
      key={again?.count ?? 0}
      again={again?.item ?? null}
      trip={trip}
      people={people}
      myId={myId}
      today={today}
      ui={ui}
      panel={wide}
      open={adding}
      inputRef={inputRef}
      onAdd={async (itemId, shown, details) => {
        const problem = await trips.add(trip.id, itemId, shown, details);
        if (!problem) showAdded(itemId);
        return problem;
      }}
      onAddMoney={async ({ id, ...money }) => {
        const problem = await send({ action: 'add_money', id: trip.id, money_id: id, ...money });
        if (!problem) showAdded(id);
        return problem;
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
      onRemoveMoney={removeMoney}
      onArrange={arrange}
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
  const hasMoney = hasMoneyIn(trip);
  const Settling = hasMoney ? MoneyIn : SettleUp;
  const settle = (
    <Settling
      trip={trip}
      people={people}
      canEdit={canEdit}
      ui={ui}
      onSend={(body) => send({ id: trip.id, ...body })}
    />
  );
  const breakdown = <Breakdown trip={trip} people={people} />;
  const report = (
    <TripReport
      trip={trip}
      people={people}
      today={today}
      themeKey={themeKey}
      onSelectTheme={onSelectTheme}
      ui={ui}
      formatMonth={formatMonth}
    />
  );
  const editing = [...trip.items, ...trip.money].some(({ id }) => id === openId);
  const hasSummary = trip.items.length > 0 || hasMoney;
  const shownView = !hasSummary ? 'spending' : wide && view === 'summary' ? 'spending' : view;
  const choice = hasSummary && (
    <Choice
      label="Show"
      options={[
        ['spending', 'Spending'],
        // On a PC it is beside the spending.
        ...(wide ? [] : [['summary', 'Summary'] as ['summary', string]]),
        ['report', 'Report'],
      ]}
      value={shownView}
      onPick={(next) => {
        setOpenId(null);
        setView(next);
      }}
    />
  );
  return (
    <main className="flex-1 space-y-3 px-3 pt-3">
      <Problem text={error} />
      {!isOffline && <Problem text={trips.error} />}
      {wide ? (
        <>
          {shownView !== 'report' ? renderSummary() : trip.end && renderSummary(true)}
          {choice && <div className="max-w-xs">{choice}</div>}
          {shownView === 'report' ? (
            report
          ) : (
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
          )}
        </>
      ) : (
        <div className="space-y-3">
          {/* The report starts with the same figures. */}
          {shownView !== 'report' ? renderSummary() : trip.end && renderSummary(true)}
          {choice}
          {waiting}
          {shownView === 'spending' ? (
            spending
          ) : shownView === 'report' ? (
            report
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
      {deleted && <UndoBar name={deleted.name} ui={ui} onUndo={undoRemove} />}
    </main>
  );
}
