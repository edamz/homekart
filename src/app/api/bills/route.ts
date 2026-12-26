import { after, NextRequest, NextResponse } from 'next/server';
import { getPerson, requireApp } from '@/lib/access';
import { billsAccess, changeBills, readBills } from '@/lib/bills';
import { billChange } from '@/lib/home-rules';
import type { Bill } from '@/lib/people-types';
import { notifyBillPaid } from '@/lib/push';
import { getMaldivesDateKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
// This code makes the app check again what the person may open.
const noAccess = () =>
  NextResponse.json(
    { error: 'Bills are not shared with you.', code: 'not_your_list' },
    { status: 403 }
  );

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

    const newId = crypto.randomUUID();
    const checked = billChange(body, me.name, getMaldivesDateKey(), newId);
    if ('error' in checked) return fail(checked.error);
    let saved: Bill[] = [];
    const problem = await changeBills(body.month, (bills) => {
      const next = checked.change(bills);
      if (typeof next !== 'string') saved = next;
      return next;
    });
    if (problem) return fail(problem);
    const bill = action === 'pay' ? saved.find((other) => other.id === id) : undefined;
    if (bill?.paid) {
      const paid = { name: bill.name, amount: bill.paid.amount };
      after(() => notifyBillPaid(me, paid, req.nextUrl.origin));
    }
    const added = action === 'save' && id === undefined;
    return NextResponse.json({ ok: true, ...(added ? { id: newId } : {}) });
  } catch (err) {
    console.error('Changing bills failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
