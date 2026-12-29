import { figure, figureOf } from '@/lib/money';
import { monthBefore } from '@/lib/home-rules';
import { billsAccess, readBills } from '@/lib/bills';
import { claimValue } from '@/lib/budget';
import { dueDate, isToPay } from '@/lib/bill-dates';
import { homeBudgetStart } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { Bill } from '@/lib/people-types';
import { notifyPeople } from '@/lib/push';
import { getSupabaseAdmin } from '@/lib/supabase';

const SENT_KEY = 'home:bill_reminder';

interface DueBill {
  bill: Bill;
  month: string;
  due: string;
}

function shiftDay(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
}

const formatDay = (date: string) =>
  new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

async function lastRun(): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', SENT_KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? data.value : null;
}

async function unpaidBills(months: string[]): Promise<DueBill[]> {
  const found = await Promise.all(
    months
      .filter((month) => month >= homeBudgetStart())
      .map(async (month) =>
        (await readBills(month)).bills.filter(isToPay).flatMap((bill) => {
          const due = dueDate(month, bill);
          return due ? [{ bill, month, due }] : [];
        })
      )
  );
  return found.flat();
}

/** Every bill from this month and the last that is overdue, or due by tomorrow. */
export async function billsToPay(today: string): Promise<DueBill[]> {
  const month = today.slice(0, 7);
  const tomorrow = shiftDay(today, 1);
  const months = [...new Set([monthBefore(month), month, tomorrow.slice(0, 7)])];
  return (await unpaidBills(months)).filter(({ due }) => due <= tomorrow);
}

function nameAndAmount({ bill }: DueBill): string {
  return bill.amount === null ? bill.name : `${bill.name} ${figure(bill.amount)}`;
}

/**
 * Tells everyone who can pay bills about those due tomorrow, and once more about
 * any that went overdue. Runs once a day, and catches up on a missed day.
 */
export async function remindAboutBills(
  today: string,
  people: Person[],
  origin: string
): Promise<void> {
  const last = await lastRun();
  if (last !== null && last >= today) return;
  const yesterday = shiftDay(today, -1);
  const tomorrow = shiftDay(today, 1);
  // After a long gap, only what is recent.
  const since = last !== null && last > shiftDay(today, -7) ? last : yesterday;

  const month = today.slice(0, 7);
  const bills = await unpaidBills([...new Set([monthBefore(month), month, tomorrow.slice(0, 7)])]);
  const overdue = bills.filter(({ due }) => due < today && due >= since);
  // Already told yesterday, unless that run was missed.
  const dueToday = bills.filter(({ due }) => due === today && last !== yesterday);
  const dueTomorrow = bills.filter(({ due }) => due === tomorrow);

  // Two runs at the same moment can't both send.
  if (!(await claimValue(SENT_KEY, today, (sent) => sent === last))) return;

  const payers = people
    .filter((person) => person.active && ['pay', 'manage'].includes(billsAccess(person)))
    .map((person) => person.id);
  const groups: Array<[DueBill[], string]> = [
    [overdue, 'overdue'],
    [dueToday, 'due today'],
    [dueTomorrow, 'due tomorrow'],
  ];
  for (const [group, when] of groups) {
    if (group.length === 0) continue;
    const [first] = group;
    const amount = figureOf(first.bill.amount);
    const single =
      when === 'overdue'
        ? `${amount ? `${amount}, was` : 'Was'} due ${formatDay(first.due)}.`
        : amount
          ? `${amount} to pay.`
          : 'No amount set yet.';
    await notifyPeople(
      payers,
      {
        title:
          group.length === 1
            ? `${first.bill.name} is ${when}`
            : `${group.length} bills are ${when}`,
        body: group.length === 1 ? single : group.map(nameAndAmount).join(', '),
        url: `/?tab=home&view=bills&month=${first.month}`,
      },
      origin
    );
  }
}
