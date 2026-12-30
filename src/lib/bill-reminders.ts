import { figure, figureOf } from '@/lib/money';
import { monthBefore } from '@/lib/home-rules';
import { billsAccess, budgetBillsAccess, readBills } from '@/lib/bills';
import { claimValue } from '@/lib/budget';
import { dueDate, isToPay } from '@/lib/bill-dates';
import { homeBudgetStart } from '@/lib/month-store';
import { peopleOf, type Person } from '@/lib/people';
import type { Bill, BillsAccess, EnvKey } from '@/lib/people-types';
import { notifyPeople } from '@/lib/push';
import { getSupabaseAdmin } from '@/lib/supabase';

const SENT_KEY = 'home:bill_reminder';

/** A separate budget whose bills these are. */
type BillsOf = { id: EnvKey; name: string };

interface DueBill {
  bill: Bill;
  month: string;
  due: string;
  /** Left out for the home budget. */
  budget?: BillsOf;
}

export const billsLink = (month: string, budget?: BillsOf) =>
  `/?tab=home&view=bills&month=${month}${budget ? `&list=${budget.id}` : ''}`;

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

async function unpaidBills(months: string[], budget?: BillsOf): Promise<DueBill[]> {
  const found = await Promise.all(
    months
      .filter((month) => budget || month >= homeBudgetStart())
      .map(async (month) =>
        (await readBills(month, budget?.id)).bills.filter(isToPay).flatMap((bill) => {
          const due = dueDate(month, bill);
          return due ? [{ bill, month, due, ...(budget ? { budget } : {}) }] : [];
        })
      )
  );
  return found.flat();
}

/** Every bill from this month and the last that is overdue, or due by tomorrow. */
export async function billsToPay(today: string, budget?: BillsOf): Promise<DueBill[]> {
  const month = today.slice(0, 7);
  const tomorrow = shiftDay(today, 1);
  const months = [...new Set([monthBefore(month), month, tomorrow.slice(0, 7)])];
  return (await unpaidBills(months, budget)).filter(({ due }) => due <= tomorrow);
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
  const months = [...new Set([monthBefore(month), month, tomorrow.slice(0, 7)])];
  const paysBills = (access: BillsAccess) => access === 'pay' || access === 'manage';
  const budgets = people
    .flatMap((person) => person.budgets ?? [])
    .filter((budget) => !budget.removed && !budget.billsOff);
  const found = await Promise.all([
    unpaidBills(months).then((bills) => ({
      bills,
      name: null,
      payers: people.filter((person) => person.active && paysBills(billsAccess(person))),
    })),
    ...budgets.map(async (budget) => ({
      bills: await unpaidBills(months, budget),
      name: budget.name,
      payers: people.filter(
        (person) =>
          person.active &&
          peopleOf(budget.id, people).includes(person.id) &&
          paysBills(budgetBillsAccess(person, budget.id, people))
      ),
    })),
  ]);

  // Two runs at the same moment can't both send.
  if (!(await claimValue(SENT_KEY, today, (sent) => sent === last))) return;

  for (const { bills, name, payers } of found) {
    await remindOf(
      [
        [bills.filter(({ due }) => due < today && due >= since), 'overdue'],
        // Already told yesterday, unless that run was missed.
        [bills.filter(({ due }) => due === today && last !== yesterday), 'due today'],
        [bills.filter(({ due }) => due === tomorrow), 'due tomorrow'],
      ],
      payers.map((person) => person.id),
      name,
      origin
    );
  }
}

/** Sends one notification for each group of bills of one budget. */
async function remindOf(
  groups: Array<[DueBill[], string]>,
  payers: EnvKey[],
  /** Null for the home budget. */
  budget: string | null,
  origin: string
): Promise<void> {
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
        body: `${budget ? `${budget}: ` : ''}${
          group.length === 1 ? single : group.map(nameAndAmount).join(', ')
        }`,
        url: billsLink(first.month, first.budget),
      },
      origin
    );
  }
}
