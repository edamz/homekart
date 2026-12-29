import { figure, round, sum } from '@/lib/money';
import { isToPay } from '@/lib/bill-dates';
import { HOME_NAME } from '@/lib/budget-name';
import { homeMoney, settle } from '@/lib/home-money';
import type { Bill, HomeData, HomePerson, SettleMove, YearData } from '@/lib/people-types';
import {
  against,
  sideFor,
  type Report,
  type ReportOptions,
  type ReportRow,
  type ReportSection,
} from '@/lib/report';

type MonthName = (monthKey: string) => string;

/** "2027-01-05" as "5 Jan". */
const shortDay = (dateKey: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${dateKey}T00:00:00Z`)
  );

/** Names on their colours. Someone who isn't in the app has no colour. */
const colorOf = (people: Array<Pick<HomePerson, 'id' | 'color'>>, id: string) =>
  people.find((person) => person.id === id)?.color ?? null;

function contributions(data: HomeData, monthName: MonthName): ReportSection {
  const holder = data.people.find((person) => person.id === data.holder);
  const rows = data.shares
    .filter((share) => share.amount > 0 || share.extra || (data.gives[share.id] ?? 0) > 0)
    .map((share): ReportRow => {
      const extra = share.extra ?? 0;
      const keeps = data.gives[share.id] ?? 0;
      const sends = round(share.amount + extra - keeps);
      const from = data.carry ? monthName(data.carry.from) : '';
      return {
        label: share.name,
        color: colorOf(data.people, share.id),
        note:
          extra > 0
            ? `${figure(extra)} extra for ${from}`
            : extra < 0
              ? `${figure(-extra)} forwarded from ${from}`
              : undefined,
        cells: [
          // Forwarded money is part of what they contribute.
          { amount: round(share.amount + Math.max(0, extra)) },
          { amount: keeps },
          {
            amount: sends,
            note:
              sends > 0 && share.id !== data.holder
                ? share.paid
                  ? 'received'
                  : 'not received yet'
                : undefined,
          },
        ],
      };
    });
  return {
    title: 'Contributions',
    total: sum(rows.map((row) => row.cells?.[0].amount ?? 0)),
    columns: ['Contributes', 'Keeps', holder ? `To ${holder.name}` : 'Sends'],
    rows,
  };
}

function groceries(data: HomeData): ReportSection {
  const rows = data.people
    .filter((person) => person.total > 0 || person.budget > 0)
    .map((person): ReportRow => ({
      label: person.name,
      color: person.color,
      ...against(person.budget, person.total),
    }));
  return { title: 'Groceries', total: sum(rows.map((row) => row.amount ?? 0)), rows };
}

function billsPaid(data: HomeData, bills: Bill[] | null): ReportSection {
  const rows = (bills ?? [])
    .filter((bill) => bill.paid || isToPay(bill))
    .map((bill): ReportRow => ({
      label: bill.name,
      note: bill.paid ? `paid ${shortDay(bill.paid.on)}` : 'not paid yet',
      amount: bill.paid?.amount ?? null,
    }));
  return { title: 'Bills Paid', total: data.bills.paid, rows };
}

/** What is with whoever pays the bills, while the month is still going. */
function withHolder(data: HomeData, monthName: MonthName): ReportSection {
  const money = homeMoney({
    ...data,
    spent: Object.fromEntries(data.people.map((person) => [person.id, person.total])),
    billsPaid: data.bills.paid,
  });
  const holder = data.people.find((person) => person.id === data.holder);
  const { carry } = data;
  // Kept by people who keep more than they contribute.
  const given = round(money.toSend + (carry?.amount ?? 0) - money.spentFromPot - money.forBills);
  const rows: ReportRow[] = [
    ...(carry && carry.amount !== 0
      ? [
          {
            label: `${carry.amount < 0 ? 'Short in' : 'Left from'} ${monthName(carry.from)}`,
            amount: carry.amount,
          },
        ]
      : []),
    { label: 'Received', amount: money.sent },
    ...(given > 0 ? [{ label: 'Given for Groceries', amount: -given }] : []),
    ...(money.spentFromPot > 0
      ? [{ label: 'Groceries Without a Budget', amount: -money.spentFromPot }]
      : []),
    ...(data.bills.paid > 0 ? [{ label: 'Bills Paid', amount: -data.bills.paid }] : []),
  ];
  return {
    title: holder ? `Now with ${holder.name}` : 'Now for Bills and Other',
    total: money.inPot,
    tone: money.inPot < 0 ? 'bad' : undefined,
    rows: money.contributed > 0 || money.extra > 0 ? rows : [],
  };
}

const describe = (moves: SettleMove[], holder: string, showDone: boolean) =>
  moves.map(
    ({ name, amount, done }) =>
      `${amount > 0 ? `${name} sends ${holder}` : `${holder} pays ${name}`} ${figure(Math.abs(amount))}${
        showDone && done ? ' (done)' : ''
      }`
  );

/** How the month came out and was settled, known from the month after it. */
function ended(month: string, next: HomeData | null, monthName: MonthName): ReportSection | null {
  const last = next?.last_month?.month === month ? next.last_month : null;
  const carry = next?.carry?.from === month ? next.carry : null;
  if (!next || (!last && !carry)) return null;
  const holder = next.people.find((person) => person.id === next.holder);
  const holderName = holder?.name ?? 'Home';
  const left = last?.left ?? carry?.left ?? 0;
  const kept = last ? sum(Object.values(last.groceries)) : 0;
  const nextName = monthName(next.month);

  // Before it is settled, what paying it back would come to.
  const settled =
    carry ?? (last && left > 0 ? settle(last, 'pay', next.people, next.holder) : null);
  const parts = Object.entries(settled?.back ?? {}).filter(([, amount]) => amount > 0);
  const isEven = parts.every(([, amount]) => amount === parts[0][1]);
  const nameOf = (id: string) =>
    [...next.people, ...next.shares].find((person) => person.id === id)?.name ?? 'Someone';
  const adds = next.shares
    .filter((share) => (share.extra ?? 0) > 0)
    .map((share) => `${share.name} adds ${figure(share.extra ?? 0)}`);
  const moves = describe(settled?.moves ?? [], holderName, carry !== null);

  const notes: string[] = [];
  if (carry?.how === 'forward') notes.push(`Forwarded to ${nextName}`);
  if (carry?.how === 'short') {
    notes.push(adds.length > 0 ? `${adds.join(', ')} in ${nextName}` : `Taken from ${nextName}`);
  }
  if (carry?.how === 'pay') notes.push('Paid back');
  if (!carry && left !== 0) notes.push('Not settled yet');
  if (moves.length > 0) {
    notes.push(`${carry ? '' : 'To pay it back: '}${moves.join(', ')}`);
  }
  if (carry && last && carry.left !== last.left) {
    notes.push(`Changed since it was settled at ${figure(carry.left)}`);
  }
  return {
    title: last?.so_far ? 'So Far' : 'How the Month Ended',
    total: Math.abs(left),
    totalNote: left < 0 ? 'short' : 'left',
    tone: left < 0 ? 'bad' : 'good',
    rows: [
      ...(last ? [{ label: `With ${holderName} after bills`, amount: last.pot }] : []),
      ...(kept !== 0
        ? [{ label: kept > 0 ? 'Left from groceries' : 'Over on groceries', amount: kept }]
        : []),
      ...(last && last.not_sent > 0
        ? [{ label: 'Never marked received, not counted', amount: last.not_sent }]
        : []),
      ...(parts.length > 0
        ? [
            {
              label: 'Split equally',
              text: isEven
                ? `${figure(parts[0][1])} each`
                : parts.map(([id, amount]) => `${nameOf(id)} ${figure(amount)}`).join(', '),
            },
          ]
        : []),
    ],
    notes,
  };
}

/** The whole home budget for a month. */
export function homeReport({
  data,
  next,
  bills,
  options,
  period,
  monthName,
}: {
  data: HomeData;
  /** The month after it, which says how this one was settled. */
  next: HomeData | null;
  /** Null for someone who can't see the bills. */
  bills: Bill[] | null;
  options: ReportOptions;
  period: string;
  monthName: MonthName;
}): Report {
  const bought = groceries(data);
  const estimate = data.estimate ?? sum(data.shares.map((share) => share.amount));
  const spent = round((bought.total ?? 0) + data.bills.paid);
  return {
    title: HOME_NAME,
    period,
    spent,
    spentNote: estimate > 0 ? `of ${figure(estimate)}` : undefined,
    side: sideFor(estimate, spent),
    parts: [
      { label: 'Groceries', amount: bought.total ?? 0, kind: 'bar' },
      { label: 'Bills', amount: data.bills.paid, kind: 'bills' },
    ],
    of: estimate,
    intro: data.starts
      ? `The home budget starts in ${monthName(data.starts)} ${data.starts.slice(0, 4)}.`
      : undefined,
    sections: [
      // Nothing is contributed before the home budget starts.
      ...(data.starts ? [] : [contributions(data, monthName)]),
      bought,
      billsPaid(data, options.bills ? bills : null),
      ...(data.starts ? [] : [ended(data.month, next, monthName) ?? withHolder(data, monthName)]),
    ].filter(
      (section) => section.rows.length > 0 || (section.title === 'Bills Paid' && section.total)
    ),
  };
}

/** The home budget over a year, up to the current month. */
export function homeYearReport(
  { year, current, months, people, bills }: YearData,
  options: ReportOptions,
  monthName: MonthName
): Report {
  const spent = sum(months.map((month) => month.spent));
  const estimate = sum(months.map((month) => month.estimate));
  const billsTotal = sum(months.map((month) => month.bills));
  const active = people.filter((person) => person.contributed > 0 || person.groceries > 0);
  return {
    title: HOME_NAME,
    period: year,
    spent,
    spentNote: estimate > 0 ? `of ${figure(estimate)}` : undefined,
    side: sideFor(estimate, spent),
    parts: [
      { label: 'Groceries', amount: round(spent - billsTotal), kind: 'bar' },
      { label: 'Bills', amount: billsTotal, kind: 'bills' },
    ],
    of: estimate,
    sections: [
      {
        title: 'By Month',
        rows: months.map((month) => ({
          label: monthName(month.month),
          note: month.month === current ? 'so far' : undefined,
          ...against(month.estimate, month.spent),
        })),
      },
      {
        title: 'By Person',
        columns: ['Contributed', 'Groceries'],
        rows: active.map((person) => ({
          label: person.name,
          color: person.color,
          cells: [{ amount: person.contributed }, { amount: person.groceries }],
        })),
      },
      {
        title: 'Bills Paid',
        total: billsTotal,
        rows: options.bills
          ? (bills ?? []).map(({ name, amount }) => ({ label: name, amount }))
          : [],
      },
    ].filter((section) => section.rows.length > 0 || section.total),
  };
}
