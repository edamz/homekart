import { readBillMonths, readBills, readBillsFor } from '@/lib/bills';
import { readPlan, readPlansFor } from '@/lib/home-plan';
import {
  inHome,
  lastMonthFrom,
  monthBefore,
  monthResult,
  yearTotals,
  type MonthResult,
} from '@/lib/home-rules';
import { homeTrends, trendMonths } from '@/lib/home-trends';
import { homeBudgetStart } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { EnvKey, LastMonth, YearData } from '@/lib/people-types';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';
import type { HomeTrends } from '@/lib/trends';

const round = (value: number) => Math.round(value * 100) / 100;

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
  return monthResult(plan, bills, spent, home);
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
  return lastMonthFrom(last, last === currentMonth, await readMonthResult(last, people));
}

/** What a year was expected to cost and did, up to the current month. */
export async function readYear(
  year: string,
  currentMonth: string,
  people: Person[]
): Promise<Pick<YearData, 'months' | 'people' | 'bills'>> {
  const months = Array.from(
    { length: 12 },
    (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`
  ).filter((month) => month >= homeBudgetStart() && month <= currentMonth);
  return yearTotals(await readMonthsFor(months, people), people);
}

/** What each of these months was planned to cost, and did. */
async function readMonthsFor(months: string[], people: Person[]) {
  if (months.length === 0) return [];
  const ids = people.filter(inHome).map((person) => person.id);
  const [plans, bills, rows] = await Promise.all([
    readPlansFor(months, people),
    readBillsFor(months),
    fetchAllRows((from, to) =>
      getSupabaseAdmin()
        .from('homekart_entries')
        .select('env_key, month_key, amount')
        .in('env_key', ids)
        .in('month_key', months)
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);
  const spent = new Map(months.map((month) => [month, {} as Record<EnvKey, number>]));
  for (const row of rows) {
    const byPerson = spent.get(row.month_key);
    if (!byPerson) continue;
    byPerson[row.env_key] = round((byPerson[row.env_key] ?? 0) + Number(row.amount || 0));
  }
  return months.map((month, index) => ({
    month,
    plan: plans[index],
    bills: bills[index],
    spent: spent.get(month) ?? {},
  }));
}

/** The home budget over the last months, for Trends. */
export async function readHomeTrends(
  month: string,
  people: Person[],
  seesBills: boolean
): Promise<HomeTrends> {
  const today = getMaldivesDateKey();
  const start = homeBudgetStart();
  const [months, bills] = await Promise.all([
    readMonthsFor(trendMonths(month, today.slice(0, 7), start), people),
    seesBills ? readBillMonths() : null,
  ]);
  return homeTrends({ month, today, start, people, months, bills });
}
