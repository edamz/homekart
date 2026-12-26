import { isToPay } from '@/lib/bill-dates';
import { homeMoney } from '@/lib/home-money';
import type { Bill, HomeData } from '@/lib/people-types';

const round = (value: number) => Math.round(value * 100) / 100;
const sum = (values: number[]) => round(values.reduce((total, value) => total + value, 0));

export interface ReportRow {
  label: string;
  note?: string;
  /** Null for a bill that isn't paid yet. */
  amount: number | null;
}

export interface HomeReport {
  sections: Array<{ title: string; total: number; rows: ReportRow[] }>;
  spent: number;
  estimate: number;
}

/**
 * The whole home budget for a month, to share or save. Each bill is named only
 * for those who can see the bills.
 */
export function homeReport(
  data: HomeData,
  bills: Bill[] | null,
  monthName: (monthKey: string) => string
): HomeReport {
  const money = homeMoney({
    ...data,
    spent: Object.fromEntries(data.people.map((person) => [person.id, person.total])),
    billsPaid: data.bills.paid,
  });
  const holder = data.people.find((person) => person.id === data.holder);
  const figure = (amount: number) => amount.toLocaleString();
  const { carry } = data;

  const contributions = data.shares
    .filter((share) => share.amount > 0 || share.extra)
    .map((share) => {
      const extra = share.extra ?? 0;
      const sends = round(share.amount + extra - (data.gives[share.id] ?? 0));
      return {
        label: share.name,
        note: [
          extra > 0 ? `${figure(extra)} extra` : '',
          extra < 0 && carry ? `${figure(-extra)} from ${monthName(carry.from)}` : '',
          sends > 0 && share.id !== data.holder
            ? `${figure(sends)} ${share.paid ? 'received' : 'not received yet'}`
            : '',
        ]
          .filter(Boolean)
          .join(', '),
        // Forwarded money is part of what they contribute.
        amount: round(share.amount + Math.max(0, extra)),
      };
    });
  const groceries = data.people
    .filter((person) => person.total > 0 || person.budget > 0)
    .map((person) => ({
      label: person.name,
      note: person.budget > 0 ? `of ${figure(person.budget)}` : '',
      amount: person.total,
    }));
  const billRows = bills
    ? bills
        .filter((bill) => bill.paid || isToPay(bill))
        .map((bill) => ({
          label: bill.name,
          note: bill.paid ? '' : 'not paid yet',
          amount: bill.paid?.amount ?? null,
        }))
    : data.bills.paid > 0
      ? [{ label: 'Bills', amount: data.bills.paid }]
      : [];
  // Kept by people who keep more than they contribute.
  const given = round(money.toSend + (carry?.amount ?? 0) - money.spentFromPot - money.forBills);
  const pot = [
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

  const spentOnGroceries = sum(groceries.map((row) => row.amount));
  return {
    sections: [
      {
        title: 'Contributions',
        total: sum(contributions.map((row) => row.amount)),
        rows: contributions,
      },
      { title: 'Groceries', total: spentOnGroceries, rows: groceries },
      { title: 'Bills Paid', total: data.bills.paid, rows: billRows },
      {
        title: holder ? `Left with ${holder.name}` : 'Left for Bills and Other',
        total: money.inPot,
        rows: contributions.length > 0 ? pot : [],
      },
    ].filter((section) => section.rows.length > 0),
    spent: round(spentOnGroceries + data.bills.paid),
    estimate: data.estimate ?? money.contributed,
  };
}

const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;

export function reportAsText(report: HomeReport, monthLabel: string): string {
  return [
    `HOMEKART HOME, ${monthLabel}`,
    ...report.sections.flatMap(({ title, total, rows }) => [
      '',
      `${title}: ${total.toLocaleString()}`,
      ...rows.map(
        ({ label, note, amount }) =>
          `- ${label}${amount === null ? '' : ` ${amount.toLocaleString()}`}${note ? ` (${note})` : ''}`
      ),
    ]),
    '',
    `Total spent: ${report.spent.toLocaleString()}${
      report.estimate > 0 ? ` of ${report.estimate.toLocaleString()}` : ''
    }`,
  ].join('\n');
}

export function reportAsCsv(report: HomeReport, monthKey: string): string {
  return [
    'Section,Name,Note,Amount,Month',
    ...report.sections.flatMap(({ title, rows }) =>
      rows.map(({ label, note, amount }) =>
        [quote(title), quote(label), quote(note ?? ''), amount ?? '', monthKey].join(',')
      )
    ),
    `Total spent,,,${report.spent},${monthKey}`,
  ].join('\n');
}
