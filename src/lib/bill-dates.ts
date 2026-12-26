import type { Bill, PaidMonth } from '@/lib/people-types';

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

const USUAL_PAYMENTS = 6;
const HIGH_PERCENT = 25;

/** What a bill has cost lately, or null when there is too little to go by. */
export function usualCost(past: PaidMonth[]): number | null {
  const recent = past.slice(-USUAL_PAYMENTS);
  if (recent.length < 2) return null;
  return Math.round(recent.reduce((sum, { amount }) => sum + amount, 0) / recent.length);
}

/** How many percent above usual an amount is, or null when that isn't much. */
export function percentAboveUsual(amount: number, past: PaidMonth[]): number | null {
  const usual = usualCost(past);
  if (!usual) return null;
  const percent = Math.round((amount / usual - 1) * 100);
  return percent >= HIGH_PERCENT ? percent : null;
}

/** Not paid yet this month, leaving out bills that may not come this month. */
export const isToPay = (bill: Bill) => !bill.paid && !bill.occasional;

/** What was paid, or until then, what is expected. 0 while that is not known. */
export const billCost = (bill: Bill) =>
  bill.paid?.amount ?? (bill.occasional ? 0 : (bill.amount ?? 0));
