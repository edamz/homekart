import { figure } from '@/lib/money';

/** How much can still be spent each day, or null outside the current month. */
export function budgetPacing(monthKey: string, budget: number, remaining: number): string | null {
  if (budget <= 0) return null;
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mvNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const currentKey = `${mvNow.getUTCFullYear()}-${String(mvNow.getUTCMonth() + 1).padStart(2, '0')}`;
  if (monthKey !== currentKey) return null;
  const daysLeft = Math.max(1, daysInMonth - mvNow.getUTCDate() + 1);
  const perDay = remaining > 0 ? Math.round(remaining / daysLeft) : 0;
  return remaining > 0 ? `~${figure(perDay)}/day (${daysLeft}d left)` : 'Over budget';
}
