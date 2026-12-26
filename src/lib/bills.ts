import { billsFor, resolveBills, totalPaid, type BillsMonth } from '@/lib/home-rules';
import { changeMonth, homeBudgetStart, readMonths } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { Bill, BillsAccess } from '@/lib/people-types';

const BILLS_PREFIX = 'home:bills:';

/** What someone may do with bills. Admins always manage them. */
export function billsAccess(person: Person): BillsAccess {
  const access = person.role === 'admin' ? 'manage' : (person.bills ?? 'none');
  return !person.canRecord && access !== 'none' ? 'see' : access;
}

/** A month's bills, those still unpaid from the month before, and earlier payments by bill id. */
export async function readBills(month: string) {
  return billsFor(await readMonths<BillsMonth>(BILLS_PREFIX), month, homeBudgetStart());
}

/** What was paid for bills in each month that has any stored. */
export async function readBillsPaid(): Promise<Record<string, number>> {
  const stored = await readMonths<BillsMonth>(BILLS_PREFIX);
  return Object.fromEntries(stored.map(({ month, value }) => [month, totalPaid(value.bills)]));
}

export function changeBills(
  month: string,
  change: (bills: Bill[]) => Bill[] | string
): Promise<string | null> {
  return changeMonth<BillsMonth>(
    BILLS_PREFIX,
    month,
    async () => ({ bills: resolveBills(await readMonths<BillsMonth>(BILLS_PREFIX), month) }),
    ({ bills }) => {
      const next = change(bills);
      return typeof next === 'string' ? next : { bills: next };
    }
  );
}
