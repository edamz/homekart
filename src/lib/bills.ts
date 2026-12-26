import { isToPay } from '@/lib/bill-dates';
import {
  changeMonth,
  homeBudgetStart,
  monthFor,
  readMonths,
  type StoredMonth,
} from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { Bill, BillsAccess, PaidMonth } from '@/lib/people-types';

const BILLS_PREFIX = 'home:bills:';

interface BillsMonth {
  bills: Bill[];
}

/** What someone may do with bills. Admins always manage them. */
export function billsAccess(person: Person): BillsAccess {
  const access = person.role === 'admin' ? 'manage' : (person.bills ?? 'none');
  return !person.canRecord && access !== 'none' ? 'see' : access;
}

function resolveBills(stored: StoredMonth<BillsMonth>[], month: string): Bill[] {
  const found = monthFor(stored, month);
  if (!found) return [];
  if (found.month === month) return found.value.bills;
  // A new month starts unpaid, without any one-time bills.
  return found.value.bills.filter((bill) => !bill.once).map((bill) => ({ ...bill, paid: null }));
}

export function monthBefore(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
}

const PAST_PAYMENTS = 12;

/** A month's bills, those still unpaid from the month before, and earlier payments by bill id. */
export async function readBills(
  month: string
): Promise<{ bills: Bill[]; unpaidBefore: string[]; past: Record<string, PaidMonth[]> }> {
  const stored = await readMonths<BillsMonth>(BILLS_PREFIX);
  const past: Record<string, PaidMonth[]> = {};
  // Paying a bill always stores that month, so these hold every payment.
  for (const earlier of stored.filter((other) => other.month < month)) {
    for (const { id, paid } of earlier.value.bills) {
      if (!paid) continue;
      const payments = [...(past[id] ?? []), { month: earlier.month, amount: paid.amount }];
      past[id] = payments.slice(-PAST_PAYMENTS);
    }
  }
  return {
    bills: resolveBills(stored, month).sort(
      (a, b) =>
        // By due day, then those without one, then those that come every few months.
        Number(a.occasional ?? false) - Number(b.occasional ?? false) ||
        (a.due_day ?? 99) - (b.due_day ?? 99) ||
        a.name.localeCompare(b.name)
    ),
    unpaidBefore: resolveBills(stored, monthBefore(month))
      .filter((bill) => isToPay(bill) && monthBefore(month) >= homeBudgetStart())
      .map((bill) => bill.name),
    past,
  };
}

/** What was paid for bills in each month that has any stored. */
export async function readBillsPaid(): Promise<Record<string, number>> {
  const stored = await readMonths<BillsMonth>(BILLS_PREFIX);
  return Object.fromEntries(
    stored.map(({ month, value }) => [
      month,
      value.bills.reduce((sum, bill) => sum + (bill.paid?.amount ?? 0), 0),
    ])
  );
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
