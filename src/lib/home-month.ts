import { monthBefore, readBills } from '@/lib/bills';
import { findHolder, homeMoney, type HomeMoney } from '@/lib/home-money';
import { inHome, readPlan } from '@/lib/home-plan';
import type { Person } from '@/lib/people';
import type { EnvKey, LastMonth } from '@/lib/people-types';
import { fetchAllRows, getSupabaseAdmin } from '@/lib/supabase';

const round = (value: number) => Math.round(value * 100) / 100;

export interface MonthResult extends HomeMoney {
  /** False when the home budget wasn't set up that month. */
  planned: boolean;
  estimate: number;
  holder: string | null;
  bills: number;
  people: Array<{ id: EnvKey; name: string; spent: number; budget: number }>;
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
    people: home.map(({ id, name }) => ({
      id,
      name,
      spent: spent[id] ?? 0,
      budget: plan.gives[id] ?? 0,
    })),
  };
}

/**
 * How the month before came out, or null when that can't be told: it isn't over
 * yet, or nothing was marked sent in it.
 */
export async function readLastMonth(
  month: string,
  currentMonth: string,
  people: Person[]
): Promise<LastMonth | null> {
  if (month > currentMonth) return null;
  const last = monthBefore(month);
  const result = await readMonthResult(last, people);
  if (!result.planned || result.sent <= 0) return null;
  return {
    month: last,
    left: result.inPot,
    not_sent: round(result.toSend - result.sent),
    // Anyone may still hold some of their own grocery money.
    groceries: Object.fromEntries(
      result.people
        .filter(({ budget }) => budget > 0)
        .map(({ id, budget, spent }) => [id, round(budget - spent)])
    ),
  };
}
