import { billsFor, resolveBills, type BillsMonth } from '@/lib/home-rules';
import { changeMonth, homeBudgetStart, readMonths } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { Bill, BillsAccess } from '@/lib/people-types';

const BILLS_PREFIX = 'home:bills:';

export const readBillMonths = () => readMonths<BillsMonth>(BILLS_PREFIX);

/** What someone may do with bills. Admins always manage them. */
export function billsAccess(person: Person): BillsAccess {
  const access = person.role === 'admin' ? 'manage' : (person.bills ?? 'none');
  return !person.canRecord && access !== 'none' ? 'see' : access;
}

/** A month's bills, those still unpaid from the month before, and earlier payments by bill id. */
export async function readBills(month: string) {
  return billsFor(await readBillMonths(), month, homeBudgetStart());
}

/** The bills of each of these months. */
export async function readBillsFor(months: string[]): Promise<Bill[][]> {
  const stored = await readBillMonths();
  return months.map((month) => resolveBills(stored, month));
}

export function changeBills(
  month: string,
  change: (bills: Bill[]) => Bill[] | string
): Promise<string | null> {
  return changeMonth<BillsMonth>(
    BILLS_PREFIX,
    month,
    async () => ({ bills: resolveBills(await readBillMonths(), month) }),
    ({ bills }) => {
      const next = change(bills);
      return typeof next === 'string' ? next : { bills: next };
    }
  );
}
