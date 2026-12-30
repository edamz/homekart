import { categoryOf } from '@/lib/categories';
import { whereItWent } from '@/lib/list-report';
import { round, sum } from '@/lib/money';
import { csvText, sideFor, type Report, type ReportRow, type ReportSection } from '@/lib/report';
import { budgetOf, hasMoneyIn, onlineMoney, shareMoney } from '@/lib/trip-money';
import { settleTrip } from '@/lib/trip-settle';
import {
  daysBetween,
  describeMoney,
  formatTripDate,
  formatTripDates,
  sumTrip,
  type TripPerson,
  type TripWithItems,
} from '@/lib/trip-types';

export interface TripReportOptions {
  /** Every item, day by day. */
  items: boolean;
  /** Who paid, gave and owes what. Without it only the totals are left. */
  people: boolean;
}

/** From the first one bought to the last. */
const inOrder = <T extends { date: string; added: string }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.added.localeCompare(b.added));

const dayHeading = (date: string) =>
  `${new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}, ${formatTripDate(date, false)}`;

/** A short-term budget to look at, share or keep, while it runs or once it has ended. */
export function tripReport({
  trip,
  people,
  today,
  options,
  formatMonth,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  today: string;
  options: TripReportOptions;
  formatMonth: (monthKey: string) => string;
}): Report {
  const { spent, months, people: paid } = sumTrip(trip);
  const budget = budgetOf(trip) ?? 0;
  const days = daysBetween(trip.start, trip.end ?? today);
  const byDay = new Map<string, typeof trip.items>();
  for (const item of inOrder(trip.items)) {
    byDay.set(item.date, [...(byDay.get(item.date) ?? []), item]);
  }
  const dayTotals = [...byDay].map(([, items]) => sum(items.map(({ amount }) => amount)));
  const labelOf = (id: string) => {
    const person = people.find((other) => other.id === id);
    return { label: person?.name ?? 'Someone Removed', color: person?.color ?? null };
  };
  const showsPeople = options.people && trip.members.length > 1;

  const everyItem: ReportSection[] = [
    {
      title: 'All Items',
      aside: { text: trip.items.length === 1 ? '1 item' : `${trip.items.length} items` },
      rows: [
        ...[...byDay].flatMap(([date, items], index): ReportRow[] => [
          { kind: 'day', label: dayHeading(date), amount: dayTotals[index] },
          ...items.map(({ items: label, amount, type, by }) => ({
            label,
            note: showsPeople ? labelOf(by).label : undefined,
            amount,
            category: categoryOf(trip.categories, type),
          })),
        ]),
        { kind: 'total', label: 'Total', amount: spent },
      ],
    },
  ];

  return {
    title: trip.name,
    period: trip.end
      ? formatTripDates(trip.start, trip.end)
      : `${formatTripDate(trip.start)} – Now`,
    spent,
    side: sideFor(budget, spent),
    parts: budget > 0 ? [{ amount: spent, kind: 'bar' }] : undefined,
    of: budget,
    facts:
      days > 0 && dayTotals.length > 0
        ? [
            { label: 'Days', amount: days },
            { label: 'Per Day', amount: round(spent / days) },
            { label: 'Biggest Day', amount: Math.max(...dayTotals) },
          ]
        : undefined,
    sections: [
      ...whereItWent(trip.items, trip.categories),
      ...(months.length > 1
        ? [
            {
              title: 'By Month',
              rows: months.map(([month, amount]) => ({ label: formatMonth(month), amount })),
            },
          ]
        : []),
      ...(showsPeople && paid.length > 0
        ? [
            {
              title: 'Who Paid',
              rows: paid.map(([id, amount]) => ({ ...labelOf(id), amount })),
            },
          ]
        : []),
      ...(options.people ? moneySections(trip, labelOf) : []),
      ...(showsPeople ? settleSections(trip, people) : []),
      ...(options.items && trip.items.length > 0 ? everyItem : []),
    ],
  };
}

/** What each one gave, and their share of what is left. */
function moneySections(
  trip: TripWithItems,
  labelOf: (id: string) => Pick<ReportRow, 'label' | 'color'>
): ReportSection[] {
  const { total, left, people } = shareMoney(trip);
  if (total <= 0) return [];
  const online = new Map(onlineMoney(trip).map(({ id, own }) => [id, own]));
  return [
    {
      title: 'Money Given',
      total,
      columns: ['Online', 'Cash', 'Total'],
      rows: people.map(({ id, amount, percent }) => ({
        ...labelOf(id),
        cells: [
          { amount: online.get(id) ?? 0 },
          { amount: round(amount - (online.get(id) ?? 0)) },
          { amount, note: `${percent}%` },
        ],
      })),
    },
    ...(people.length > 1 && left > 0
      ? [
          {
            title: 'Share of the Surplus',
            total: left,
            tone: 'good' as const,
            rows: people.map(({ id, due }) => ({ ...labelOf(id), amount: due })),
          },
        ]
      : []),
  ];
}

/** What was sent to settle up, and what still has to be. */
function settleSections(trip: TripWithItems, people: TripPerson[]): ReportSection[] {
  if (hasMoneyIn(trip) || trip.split === 'none') return [];
  const { transfers, nameOf } = settleTrip(trip, people);
  if (transfers.length + trip.payments.length === 0) return [];
  return [
    {
      title: 'Settle Up',
      aside: transfers.length === 0 ? { text: 'All Settled', tone: 'good' } : undefined,
      rows: [
        ...trip.payments.map(({ from, to, amount }) => ({
          label: `${nameOf(from)} sent ${nameOf(to)}`,
          amount,
        })),
        ...transfers.map(({ from, to, amount }) => ({
          label: `${from.name} to ${to.name}`,
          note: 'not sent yet',
          amount,
        })),
      ],
    },
  ];
}

/** Every item in a row of its own, then the money given. */
export function tripCsv(trip: TripWithItems, people: TripPerson[]): string {
  const nameOf = (id: string) =>
    people.find((person) => person.id === id)?.name ?? 'Someone Removed';
  const line = (cells: Array<string | number>) =>
    cells.map((cell) => (typeof cell === 'number' ? cell.toFixed(2) : csvText(cell))).join(',');
  const isAbroad = trip.items.some(({ foreign }) => foreign);
  const items = inOrder(trip.items);
  const money = inOrder(trip.money);
  return [
    line([
      ...['Date', 'Item', 'Category', 'Paid By', 'Paid With', 'Amount'],
      ...(isAbroad ? ['Other Money', 'Currency'] : []),
    ]),
    ...items.map(({ date, items: name, type, by, cash, amount, foreign }) =>
      line([
        date,
        name,
        categoryOf(trip.categories, type).name,
        nameOf(by),
        cash ? 'Cash' : 'Online',
        amount,
        ...(isAbroad ? [foreign?.amount ?? '', foreign?.currency ?? ''] : []),
      ])
    ),
    line(['', 'Total', '', '', '', sum(items.map(({ amount }) => amount))]),
    ...(money.length > 0
      ? [
          '',
          line(['Date', 'Money In', '', 'Given By', 'Given As', 'Amount']),
          ...money.map((one) =>
            line([
              one.date,
              describeMoney(one, people),
              '',
              nameOf(one.by),
              one.to ? 'Online' : 'Cash',
              one.amount,
            ])
          ),
        ]
      : []),
  ].join('\r\n');
}
