import { round, sum } from '@/lib/money';
import {
  billsFor,
  inHome,
  yearTotals,
  type BillsMonth,
  type HomeMember,
  type HomePlan,
  type StoredMonth,
} from '@/lib/home-rules';
import type { Bill, EnvKey } from '@/lib/people-types';
import { monthsUpTo, type HomeTrends, type TrendBill } from '@/lib/trends';

const PAST_BILLS = 6;

function middle(amounts: number[]): number | null {
  if (amounts.length === 0) return null;
  const sorted = [...amounts].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[half] : round((sorted[half - 1] + sorted[half]) / 2);
}

/** The open month, the ones it is compared with, and the rest of its year. */
export function trendMonths(month: string, currentMonth: string, start: string): string[] {
  const year = month.slice(0, 4);
  const inYear = Array.from(
    { length: 12 },
    (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`
  );
  return [...new Set([...monthsUpTo(month), ...inYear])]
    .filter((key) => key >= start && key <= currentMonth)
    .sort();
}

/** What Trends shows for the home budget. */
export function homeTrends({
  month,
  today,
  start,
  people,
  months,
  bills,
}: {
  month: string;
  today: string;
  /** The first month of the home budget. */
  start: string;
  people: HomeMember[];
  /** Everything in `trendMonths`. */
  months: Array<{
    month: string;
    plan: HomePlan;
    bills: Bill[];
    /** Groceries by person. */
    spent: Record<EnvKey, number>;
  }>;
  /** Every stored month of bills, or null for someone who can't see them. */
  bills: StoredMonth<BillsMonth>[] | null;
}): HomeTrends {
  const totals = yearTotals(months, people).months;
  const window = monthsUpTo(month);
  const shown = months.filter((other) => window.includes(other.month));
  const inYear = totals.filter((other) => other.month.startsWith(month.slice(0, 4)));
  const finished = inYear.filter((other) => other.month < today.slice(0, 7) && other.estimate > 0);
  const isOpen = shown.some((other) => other.month === month);
  return {
    month,
    today,
    starts: start,
    months: totals.filter((other) => window.includes(other.month)),
    people: people
      .filter(inHome)
      .map(({ id, name, color }) => ({
        id,
        name,
        color,
        months: shown.map(({ spent, plan }) => ({
          spent: spent[id] ?? 0,
          budget: plan.gives[id] ?? 0,
        })),
      }))
      .filter((person) => person.months.some(({ spent, budget }) => spent > 0 || budget > 0)),
    bills: bills && (isOpen ? trendBills(bills, month, start) : []),
    year: {
      spent: sum(inYear.map((other) => other.spent)),
      left: sum(finished.map((other) => other.estimate - other.spent)),
      finished: finished.length,
    },
  };
}

function trendBills(stored: StoredMonth<BillsMonth>[], month: string, start: string): TrendBill[] {
  const { bills, past } = billsFor(stored, month, start);
  return bills.map(({ id, name, amount, occasional, paid }) => {
    // Payments from trying it out don't count.
    const before = (past[id] ?? []).filter((payment) => payment.month >= start);
    return {
      id,
      name,
      occasional: occasional === true,
      amount,
      usual: middle(before.slice(-PAST_BILLS).map((payment) => payment.amount)),
      paid: paid?.amount ?? null,
      last: before.at(-1) ?? null,
    };
  });
}
