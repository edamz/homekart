import { chunksOf } from '@/lib/entry-marks';
import {
  billsFor,
  inHome,
  resolveBills,
  type BillsMonth,
  type StoredMonth,
} from '@/lib/home-rules';
import { changeMonth, homeBudgetStart, readMonths } from '@/lib/month-store';
import { billsWithNames } from '@/lib/names-now';
import { budgetRole, findBudget, readPeople, type Person } from '@/lib/people';
import type { Bill, BillsAccess, EnvKey } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

// Bills of the home budget, and of each separate budget by its id. A bill paid in a
// separate budget is also an item in its spending, so everything there counts it.
const HOME_BILLS = 'home:bills:';
export const BUDGET_BILLS = 'budget-bills:';
const prefixOf = (budget: EnvKey | null) =>
  budget === null ? HOME_BILLS : `${BUDGET_BILLS}${budget}:`;
const CHUNK = 100;

/** What someone in the home budget may do with its bills. Admins always manage them. */
export function billsAccess(person: Person): BillsAccess {
  if (!inHome(person)) return 'none';
  const access = person.role === 'admin' ? 'manage' : (person.bills ?? 'none');
  return !person.canRecord && access !== 'none' ? 'see' : access;
}

/** What someone may do with the bills of a separate budget. Members can pay unless told otherwise. */
export function budgetBillsAccess(person: Person, budgetId: EnvKey, people: Person[]): BillsAccess {
  const budget = findBudget(budgetId, people);
  const role = budget && budgetRole(person, budgetId, people);
  if (!budget || !role || budget.billsOff) return 'none';
  if (role === 'manager') return 'manage';
  const access = budget.bills?.[person.id] ?? 'pay';
  return role === 'viewer' && access !== 'none' ? 'see' : access;
}

/** Uses what the items say now. A bill whose item was deleted is no longer paid. */
async function followItems(stored: StoredMonth<BillsMonth>[]): Promise<StoredMonth<BillsMonth>[]> {
  const ids = stored.flatMap(({ value }) =>
    value.bills.flatMap(({ paid }) => (paid?.entry ? [paid.entry] : []))
  );
  if (ids.length === 0) return stored;
  const found = await Promise.all(
    chunksOf(ids, CHUNK).map(async (chunk) => {
      const { data, error } = await getSupabaseAdmin()
        .from('homekart_entries')
        .select('id, amount, entry_date')
        .is('deleted_at', null)
        .in('id', chunk);
      if (error) throw new Error(error.message);
      return data ?? [];
    })
  );
  const items = new Map(found.flat().map((item) => [item.id, item]));
  const follow = (bill: Bill): Bill => {
    if (!bill.paid?.entry) return bill;
    const item = items.get(bill.paid.entry);
    if (!item) return { ...bill, paid: null };
    const on = item.entry_date ?? bill.paid.on;
    return { ...bill, paid: { ...bill.paid, amount: Number(item.amount), on } };
  };
  return stored.map(({ month, value }) => ({
    month,
    value: { ...value, bills: value.bills.map(follow) },
  }));
}

export async function readBillMonths(budget: EnvKey | null = null) {
  const [months, people] = await Promise.all([
    readMonths<BillsMonth>(prefixOf(budget)),
    readPeople(),
  ]);
  const stored = months.map(({ month, value }) => ({
    month,
    value: billsWithNames(value, people),
  }));
  return budget === null ? stored : followItems(stored);
}

/** A month's bills, those still unpaid from the month before, and earlier payments by bill id. */
export async function readBills(month: string, budget: EnvKey | null = null) {
  return billsFor(await readBillMonths(budget), month, budget === null ? homeBudgetStart() : '');
}

/** The bills of each of these months. */
export async function readBillsFor(months: string[]): Promise<Bill[][]> {
  const stored = await readBillMonths();
  return months.map((month) => resolveBills(stored, month));
}

export async function changeBills(
  month: string,
  change: (bills: Bill[]) => Bill[] | string,
  budget: EnvKey | null = null
): Promise<string | null> {
  return changeMonth<BillsMonth>(
    prefixOf(budget),
    month,
    async () => ({ bills: resolveBills(await readBillMonths(budget), month) }),
    async (stored) => {
      const { bills } = billsWithNames(stored, await readPeople());
      const now =
        budget === null ? bills : (await followItems([{ month, value: { bills } }]))[0].value.bills;
      const next = change(now);
      return typeof next === 'string' ? next : { bills: next };
    }
  );
}
