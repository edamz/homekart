import { monthBefore, readBills, readBillsPaid } from '@/lib/bills';
import { findHolder, homeMoney, type HomeMoney } from '@/lib/home-money';
import { inHome, readPlan, readPlansFor } from '@/lib/home-plan';
import { homeBudgetStart } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { EnvKey, HomeShare, LastMonth, YearMonth } from '@/lib/people-types';
import { fetchAllRows, getSupabaseAdmin } from '@/lib/supabase';

const round = (value: number) => Math.round(value * 100) / 100;

export interface MonthResult extends HomeMoney {
  /** False when the home budget wasn't set up that month. */
  planned: boolean;
  estimate: number;
  holder: string | null;
  bills: number;
  people: Array<{ id: EnvKey; name: string; spent: number; budget: number }>;
  shares: HomeShare[];
}

/** How a month in the home budget came out. */
export async function readMonthResult(month: string, people: Person[]): Promise<MonthResult> {
  const home = people.filter(inHome);
  const [plan, { bills }, rows] = await Promise.all([
    readPlan(month, people),
    readBills(month),
    fetchAllRows((from, to) =>
      getSupabaseAdmin()
        .from('homekart_entries')
        .select('env_key, amount')
        .in(
          'env_key',
          home.map((person) => person.id)
        )
        .eq('month_key', month)
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);
  const spent: Record<EnvKey, number> = {};
  for (const row of rows) {
    spent[row.env_key] = round((spent[row.env_key] ?? 0) + Number(row.amount || 0));
  }
  const billsPaid = round(bills.reduce((sum, bill) => sum + (bill.paid?.amount ?? 0), 0));
  const holder = findHolder(home);
  const money = homeMoney({
    shares: plan.shares,
    gives: plan.gives,
    carry: plan.carry ?? null,
    holder: holder?.id ?? null,
    spent,
    billsPaid,
  });
  return {
    ...money,
    planned: plan.from !== null,
    estimate: plan.estimate ?? money.contributed,
    holder: holder?.name ?? null,
    bills: billsPaid,
    shares: plan.shares,
    people: home.map(({ id, name }) => ({
      id,
      name,
      spent: spent[id] ?? 0,
      budget: plan.gives[id] ?? 0,
    })),
  };
}

/** Adds the grocery money people didn't use, less what they paid from their own pocket. */
export function settledWith(pot: number, { people }: Pick<MonthResult, 'people'>) {
  const groceries: Record<EnvKey, number> = Object.fromEntries(
    people
      .filter(({ budget }) => budget > 0)
      .map(({ id, budget, spent }) => [id, round(budget - spent)])
  );
  return {
    groceries,
    left: round(Object.values(groceries).reduce((sum, amount) => sum + amount, pot)),
  };
}

/**
 * How the month before came out, or null when that can't be told: it isn't over
 * yet, or nothing was marked sent in it. A month that is already short counts
 * before it is over, so the next one can be planned with that in mind.
 */
export async function readLastMonth(
  month: string,
  currentMonth: string,
  people: Person[]
): Promise<LastMonth | null> {
  const last = monthBefore(month);
  if (last > currentMonth) return null;
  const soFar = last === currentMonth;
  const result = await readMonthResult(last, people);
  if (!result.planned || (result.sent <= 0 && result.toSend > 0)) return null;
  if (result.contributed <= 0) return null;
  const notSent = round(result.toSend - result.sent);
  // What is still to be sent can arrive before the month is over.
  const pot = soFar ? round(result.inPot + notSent) : result.inPot;
  const { groceries, left } = settledWith(pot, result);
  if (soFar && left >= 0) return null;
  return {
    month: last,
    pot,
    groceries,
    left,
    so_far: soFar,
    not_sent: soFar ? 0 : notSent,
    contributed: result.shares
      .filter((share) => share.amount > 0)
      .map(({ id, name, amount }) => ({ id, name, amount })),
  };
}

/** What each month of a year was expected to cost and did, up to the current one. */
export async function readYear(
  year: string,
  currentMonth: string,
  people: Person[]
): Promise<YearMonth[]> {
  const months = Array.from(
    { length: 12 },
    (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`
  ).filter((month) => month >= homeBudgetStart() && month <= currentMonth);
  if (months.length === 0) return [];
  const ids = people.filter(inHome).map((person) => person.id);
  const [plans, billsPaid, rows] = await Promise.all([
    readPlansFor(months, people),
    readBillsPaid(),
    fetchAllRows((from, to) =>
      getSupabaseAdmin()
        .from('homekart_entries')
        .select('month_key, amount')
        .in('env_key', ids)
        .in('month_key', months)
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);
  const spent: Record<string, number> = {};
  for (const row of rows) {
    spent[row.month_key] = (spent[row.month_key] ?? 0) + Number(row.amount || 0);
  }
  return months.map((month, index) => ({
    month,
    estimate:
      plans[index].estimate ??
      round(plans[index].shares.reduce((sum, share) => sum + share.amount, 0)),
    spent: round((spent[month] ?? 0) + (billsPaid[month] ?? 0)),
  }));
}
