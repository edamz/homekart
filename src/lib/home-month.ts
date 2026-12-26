import { monthBefore, readBills } from '@/lib/bills';
import { inHome, readPlan } from '@/lib/home-plan';
import type { Person } from '@/lib/people';
import type { LastMonth } from '@/lib/people-types';
import { fetchAllRows, getSupabaseAdmin } from '@/lib/supabase';

const round = (value: number) => Math.round(value * 100) / 100;

export interface MonthResult {
  /** False when the home budget wasn't set up that month. */
  planned: boolean;
  /** Only shares marked paid. */
  collected: number;
  uncollected: number;
  carried: number;
  spent: Array<{ name: string; total: number }>;
  bills: number;
  left: number;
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
  const sumShares = (paid: boolean) =>
    round(plan.shares.reduce((sum, share) => sum + (share.paid === paid ? share.amount : 0), 0));
  const spent = home
    .map(({ id, name }) => ({
      name,
      total: round(
        rows.reduce((sum, row) => sum + (row.env_key === id ? Number(row.amount || 0) : 0), 0)
      ),
    }))
    .filter(({ total }) => total !== 0);
  const collected = sumShares(true);
  const carried = plan.carry?.amount ?? 0;
  const paidBills = round(bills.reduce((sum, bill) => sum + (bill.paid?.amount ?? 0), 0));
  const totalSpent = spent.reduce((sum, { total }) => sum + total, 0);
  return {
    planned: plan.from !== null,
    collected,
    uncollected: sumShares(false),
    carried,
    spent,
    bills: paidBills,
    left: round(collected + carried - totalSpent - paidBills),
  };
}

/**
 * What the month before left over or overspent, or null when that can't be told:
 * it isn't over yet, or nobody was marked paid in it.
 */
export async function readLastMonth(
  month: string,
  currentMonth: string,
  people: Person[]
): Promise<LastMonth | null> {
  if (month > currentMonth) return null;
  const last = monthBefore(month);
  const { planned, collected, uncollected, left } = await readMonthResult(last, people);
  return planned && collected > 0 ? { month: last, left, uncollected } : null;
}
