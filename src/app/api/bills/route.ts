import { after, NextRequest, NextResponse } from 'next/server';
import { getPerson, requireApp } from '@/lib/access';
import { billsAccess, changeBills, readBills } from '@/lib/bills';
import { notifyBillPaid } from '@/lib/push';
import { getMaldivesDateKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_BILLS = 50;
const MAX_AMOUNT = 1e9;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
// This code makes the app check again what the person may open.
const noAccess = () =>
  NextResponse.json(
    { error: 'Bills are not shared with you.', code: 'not_your_list' },
    { status: 403 }
  );

const isEmpty = (raw: unknown) => raw === undefined || raw === null || raw === '';

/** An amount above 0, or null. */
function parseAmount(raw: unknown): number | null {
  const amount = Math.round(Number(raw) * 100) / 100;
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const month = req.nextUrl.searchParams.get('month') ?? '';
  if (!MONTH.test(month)) return fail('Choose a month.');
  try {
    const me = await getPerson(req);
    const access = me ? billsAccess(me) : 'none';
    if (access === 'none') return noAccess();
    const { bills, unpaidBefore, past } = await readBills(month);
    return NextResponse.json({ month, access, bills, unpaid_before: unpaidBefore, past });
  } catch (err) {
    console.error('Loading bills failed', err);
    return fail('Could not load bills.', 500);
  }
}

/** Pays bills, and for those who manage them, adds, changes and removes them. */
export async function POST(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (typeof body?.month !== 'string' || !MONTH.test(body.month)) return fail('Choose a month.');

  try {
    const me = await getPerson(req);
    const access = me ? billsAccess(me) : 'none';
    if (!me || access === 'none') return noAccess();
    const { action, id } = body;
    const paying = action === 'pay' || action === 'unpay';
    if (!paying && action !== 'save' && action !== 'remove') return fail('Nothing to change.');
    if (access === 'see') return fail('You can see bills but not change them.', 403);
    if (!paying && access !== 'manage') return fail('You can pay bills but not change them.', 403);

    const amount = parseAmount(body.amount);
    if (action === 'pay' && amount === null) return fail('Enter the amount paid.');
    const name = String(body.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    // Both may be left empty, for bills that change each month.
    const occasional = body.occasional === true;
    const due_day = occasional || isEmpty(body.due_day) ? null : Number(body.due_day);
    if (action === 'save') {
      if (!name) return fail('Enter a name for the bill.');
      if (amount === null && !isEmpty(body.amount)) {
        return fail('Enter an amount above 0, or leave it empty.');
      }
      if (due_day !== null && !(Number.isInteger(due_day) && due_day >= 1 && due_day <= 31)) {
        return fail('Choose a due day from 1 to 31, or leave it empty.');
      }
    }

    const newId = crypto.randomUUID();
    let paidBill = null as { name: string; amount: number } | null;
    const problem = await changeBills(body.month, (bills) => {
      if (action === 'save') {
        const details = { name, amount, due_day, occasional };
        const sameName = bills.some(
          (bill) => bill.id !== id && bill.name.toLowerCase() === name.toLowerCase()
        );
        if (sameName) return 'There is already a bill with that name.';
        if (id === undefined) {
          if (bills.length >= MAX_BILLS) return 'That is as many bills as Home can hold.';
          return [...bills, { id: newId, ...details, paid: null }];
        }
        if (!bills.some((bill) => bill.id === id)) return 'That bill was removed.';
        return bills.map((bill) => (bill.id === id ? { ...bill, ...details } : bill));
      }

      const bill = bills.find((other) => other.id === id);
      if (!bill) return 'That bill was removed.';
      if (action === 'remove') return bills.filter((other) => other.id !== id);
      if (action === 'pay' && bill.paid) return `${bill.paid.by} already paid this.`;
      if (action === 'pay') paidBill = { name: bill.name, amount: amount ?? 0 };
      const paid =
        action === 'pay' ? { amount: amount ?? 0, by: me.name, on: getMaldivesDateKey() } : null;
      return bills.map((other) => (other.id === id ? { ...other, paid } : other));
    });
    if (problem) return fail(problem);
    if (paidBill) {
      const paid = paidBill;
      after(() => notifyBillPaid(me, paid, req.nextUrl.origin));
    }
    const added = action === 'save' && id === undefined;
    return NextResponse.json({ ok: true, ...(added ? { id: newId } : {}) });
  } catch (err) {
    console.error('Changing bills failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
