import { round, sum } from '@/lib/money';
import type { EnvKey, PersonColor } from '@/lib/people-types';
import { budgetOf, hasMoneyIn, shareMoney } from '@/lib/trip-money';
import { settleTrip } from '@/lib/trip-settle';
import { sideFor, type Report } from '@/lib/report';

/** What short-term spending can go on, in the order it is shown. */
export const TRIP_TYPES = [
  'travel',
  'room',
  'food',
  'gifts',
  'shopping',
  'medical',
  'misc',
] as const;
export type TripType = (typeof TRIP_TYPES)[number];

/** Written out in full because Tailwind only finds complete class names. */
export const TRIP_TYPE_INFO: Record<TripType, { label: string; dot: string }> = {
  travel: { label: 'Travel', dot: 'bg-sky-500' },
  room: { label: 'Accommodation', dot: 'bg-violet-500' },
  food: { label: 'Food', dot: 'bg-emerald-500' },
  gifts: { label: 'Gifts', dot: 'bg-pink-500' },
  shopping: { label: 'Shopping', dot: 'bg-amber-500' },
  medical: { label: 'Medical', dot: 'bg-red-500' },
  misc: { label: 'Misc', dot: 'bg-slate-500' },
};

export const TRIP_SPLITS = ['none', 'person', 'family'] as const;
export type TripSplit = (typeof TRIP_SPLITS)[number];

/** What the app counts in. */
export const HOME_CURRENCY = 'MVR';

/** What an amount in other money is at home. */
export const convert = (amount: number, rate: number) => round(amount * rate);

/**
 * A budget for a trip or an event. It runs from when it is started until it is
 * ended, across months and years, and is never part of a monthly budget.
 */
export interface Trip {
  id: string;
  name: string;
  /** What it looks like to anyone who hasn't chosen a theme for it. */
  color: PersonColor;
  /** Null when no amount was set. */
  budget: number | null;
  start: string;
  /** Null while it is running. */
  end: string | null;
  /** Who started it. */
  owner: EnvKey;
  /** Who can see it and add to it, the owner included. */
  members: EnvKey[];
  /** How the cost is shared, or 'none' when it isn't. */
  split: TripSplit;
  /** Money used there, and how much one of it is at home. */
  currency: string | null;
  rate: number | null;
  /** What each person plans to give. Real money is in `money`. */
  put_in: Record<EnvKey, number>;
}

export interface TripItem {
  id: string;
  items: string;
  amount: number;
  type: TripType;
  date: string;
  /** Who paid. */
  by: EnvKey;
  added: string;
  /** Who shares it, when that isn't everyone. */
  for?: EnvKey[];
  /** What was really paid, when it was in other money. `amount` is what that is at home. */
  foreign?: { currency: string; amount: number; rate: number };
  /** Paid from the cash everyone put in. Otherwise it was by card or transfer. */
  cash?: true;
}

/** Money sent between people to settle up. */
export interface TripPayment {
  id: string;
  from: EnvKey;
  to: EnvKey;
  amount: number;
  added: string;
}

/** Money really given: cash, or sent online to whoever pays. */
export interface TripMoney {
  id: string;
  by: EnvKey;
  /** Who it was sent to online. Left out for cash. */
  to?: EnvKey;
  amount: number;
  date: string;
  added: string;
}

/** The surplus one person got back. */
export interface TripReturn {
  by: EnvKey;
  amount: number;
  added: string;
}

/** Something deleted, kept until it is put back or deleted for good. */
export type TripDeleted = { id: string; deleted: string } & (
  { kind: 'item'; row: TripItem } | { kind: 'money'; row: TripMoney }
);

export interface TripWithItems extends Trip {
  items: TripItem[];
  payments: TripPayment[];
  money: TripMoney[];
  returns: TripReturn[];
  /** What was deleted, the last one first. */
  bin: TripDeleted[];
  /** Whether the person asking may change, end or delete it. */
  can_manage: boolean;
}

export interface TripPerson {
  id: EnvKey;
  name: string;
  color: PersonColor;
  /** Whether an admin lets them use short-term budgets. */
  allowed: boolean;
}

export interface TripsData {
  trips: TripWithItems[];
  people: TripPerson[];
}

/** Money given in a few words, such as "Transfer, Kudey to Adam". */
export function describeMoney(
  { by, to }: TripMoney,
  people: Array<Pick<TripPerson, 'id' | 'name'>>
): string {
  const nameOf = (id: string) =>
    people.find((person) => person.id === id)?.name ?? 'Someone Removed';
  return to ? `Transfer, ${nameOf(by)} to ${nameOf(to)}` : `Money In from ${nameOf(by)}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many days it covers, counting the first and the last. */
export function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;
}

export function formatTripDate(iso: string, withYear = true): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
    .format(new Date(`${iso}T00:00:00Z`))
    .replace('Sept', 'Sep');
}

/** "28 Dec 2026 – 8 Jan 2027", or "14 Nov – 19 Nov 2026" within a year. */
export function formatTripDates(start: string, end: string): string {
  if (start === end) return formatTripDate(start);
  return `${formatTripDate(start, start.slice(0, 4) !== end.slice(0, 4))} – ${formatTripDate(end)}`;
}

/** Adds up amounts under a name, such as each month's. */
function totals<K extends string>(items: TripItem[], keyOf: (item: TripItem) => K): Map<K, number> {
  const found = new Map<K, number>();
  for (const item of items) {
    const key = keyOf(item);
    found.set(key, round((found.get(key) ?? 0) + item.amount));
  }
  return found;
}

/** What it came to, by what it went on, by month and by who paid. */
export function sumTrip(items: TripItem[]) {
  const types = totals(items, (item) => item.type);
  return {
    spent: sum(items.map((item) => item.amount)),
    types: TRIP_TYPES.map((type) => ({ type, amount: types.get(type) ?? 0 })).filter(
      ({ amount }) => amount > 0
    ),
    months: [...totals(items, (item) => item.date.slice(0, 7))].sort(([a], [b]) =>
      a.localeCompare(b)
    ),
    people: [...totals(items, (item) => item.by)].sort(([, a], [, b]) => b - a),
  };
}

/** The trip as a picture to keep or send. */
export function tripReport(
  trip: TripWithItems,
  people: TripPerson[],
  formatMonth: (monthKey: string) => string
): Report {
  const { spent, types, months, people: paid } = sumTrip(trip.items);
  const most = Math.max(1, ...types.map(({ amount }) => amount));
  const budget = budgetOf(trip) ?? 0;
  const { total: putIn, left, people: puts } = shareMoney(trip);
  const transfers =
    hasMoneyIn(trip) || trip.split === 'none' || trip.members.length < 2
      ? []
      : settleTrip(trip, people).transfers;
  const labelOf = (id: string) => {
    const person = people.find((other) => other.id === id);
    return { label: person?.name ?? 'Someone Removed', color: person?.color ?? null };
  };
  return {
    title: trip.name,
    period: trip.end
      ? formatTripDates(trip.start, trip.end)
      : `${formatTripDate(trip.start)} – Now`,
    spent,
    side: sideFor(budget, spent),
    parts: budget > 0 ? [{ amount: spent, kind: 'bar' }] : undefined,
    of: budget,
    sections: [
      {
        title: 'Where It Went',
        rows: types.map(({ type, amount }) => ({
          label: TRIP_TYPE_INFO[type].label,
          amount,
          bar: amount / most,
        })),
      },
      ...(months.length > 1
        ? [
            {
              title: 'By Month',
              rows: months.map(([month, amount]) => ({ label: formatMonth(month), amount })),
            },
          ]
        : []),
      ...(trip.members.length > 1
        ? [
            {
              title: 'Who Paid',
              rows: paid.map(([id, amount]) => ({ ...labelOf(id), amount })),
            },
          ]
        : []),
      ...(putIn > 0
        ? [
            {
              title: 'Money Given',
              total: putIn,
              rows: puts.map(({ id, amount, percent }) => ({
                ...labelOf(id),
                note: `${percent}%`,
                amount,
              })),
            },
          ]
        : []),
      ...(puts.length > 1 && left > 0
        ? [
            {
              title: 'Share of the Surplus',
              total: left,
              tone: 'good' as const,
              rows: puts.map(({ id, due }) => ({ ...labelOf(id), amount: due })),
            },
          ]
        : []),
      ...(transfers.length > 0
        ? [
            {
              title: 'Settle Up',
              rows: transfers.map(({ from, to, amount }) => ({
                label: `${from.name} to ${to.name}`,
                amount,
              })),
            },
          ]
        : []),
    ],
  };
}
