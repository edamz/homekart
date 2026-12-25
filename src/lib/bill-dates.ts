import type { Bill } from '@/lib/people-types';

/** The due date in a month, if it has one. The 31st falls on the last day of a short month. */
export function dueDate(month: string, bill: Bill): string | null {
  if (bill.due_day === null) return null;
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `${month}-${String(Math.min(bill.due_day, lastDay)).padStart(2, '0')}`;
}

/** `today` is a date like 2026-12-25. */
export function isOverdue(month: string, bill: Bill, today: string): boolean {
  const due = dueDate(month, bill);
  return !bill.paid && due !== null && due < today;
}

/** What was paid, or until then, what is expected. 0 while there is no amount. */
export const billCost = (bill: Bill) => bill.paid?.amount ?? bill.amount ?? 0;
