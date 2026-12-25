import { changeMonth, monthFor, readMonths, type StoredMonth } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { Bill, BillsAccess } from '@/lib/people-types';

const BILLS_PREFIX = 'home:bills:';

interface BillsMonth {
  bills: Bill[];
}

/** What someone may do with bills. Admins always manage them. */
export function billsAccess(person: Person): BillsAccess {
  const access = person.role === 'admin' ? 'manage' : (person.bills ?? 'none');
  return !person.canRecord && access !== 'none' ? 'see' : access;
}

/** What a bill costs: what was paid, or until then, what is expected. */
export const billCost = (bill: Bill) => bill.paid?.amount ?? bill.amount;

function resolveBills(stored: StoredMonth<BillsMonth>[], month: string): Bill[] {
  const found = monthFor(stored, month);
  if (!found) return [];
  if (found.month === month) return found.value.bills;
  // A new month starts unpaid, without the one-time bills.
  return found.value.bills.filter((bill) => !bill.once).map((bill) => ({ ...bill, paid: null }));
}

export function monthBefore(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
}

/** A month's bills by due day, and the names still unpaid from the month before. */
export async function readBills(month: string): Promise<{ bills: Bill[]; unpaidBefore: string[] }> {
  const stored = await readMonths<BillsMonth>(BILLS_PREFIX);
  return {
    bills: resolveBills(stored, month).sort(
      (a, b) => a.due_day - b.due_day || a.name.localeCompare(b.name)
    ),
    unpaidBefore: resolveBills(stored, monthBefore(month))
      .filter((bill) => !bill.paid)
      .map((bill) => bill.name),
  };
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
