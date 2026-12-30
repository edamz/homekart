import { after, NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { billsAccess, budgetBillsAccess, changeBills, readBills } from '@/lib/bills';
import { alertIfNearBudget } from '@/lib/budget';
import { billChange } from '@/lib/home-rules';
import type { Bill, BillsAccess, EnvKey } from '@/lib/people-types';
import { notifyBillPaid, notifyHomeEntries } from '@/lib/push';
import { recorders, saveRecorder } from '@/lib/recorders';
import { getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
// This code makes the app check again what the person may open.
const noAccess = () =>
  NextResponse.json(
    { error: 'Bills are not shared with you.', code: 'not_your_list' },
    { status: 403 }
  );

/** Who is asking, and what they may do with the bills of a separate budget, or the home one. */
async function whoAsks(req: NextRequest, budget: EnvKey | null) {
  const me = await getPerson(req);
  const access: BillsAccess = !me
    ? 'none'
    : budget === null
      ? billsAccess(me)
      : budgetBillsAccess(me, budget, await getPeople(req));
  return { me, access };
}

export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const month = req.nextUrl.searchParams.get('month') ?? '';
  const budget = req.nextUrl.searchParams.get('list');
  if (!MONTH.test(month)) return fail('Choose a month.');
  try {
    const { access } = await whoAsks(req, budget);
    if (access === 'none') return noAccess();
    const { bills, unpaidBefore, past } = await readBills(month, budget);
    return NextResponse.json({ month, access, bills, unpaid_before: unpaidBefore, past });
  } catch (err) {
    console.error('Loading bills failed', err);
    return fail('Could not load bills.', 500);
  }
}

/** Deletes the item of a payment that was taken back. */
async function removeItem(id: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from('homekart_entries').delete().eq('id', id);
  if (error) throw new Error(error.message);
  await recorders.remove([id]).catch((err) => console.error('Clearing who paid failed', err));
}

/** Pays bills, and for those who manage them, adds, changes and removes them. */
export async function POST(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (typeof body?.month !== 'string' || !MONTH.test(body.month)) return fail('Choose a month.');
  const month: string = body.month;
  const budget = typeof body.list === 'string' ? body.list : null;

  try {
    const { me, access } = await whoAsks(req, budget);
    if (!me || access === 'none') return noAccess();
    const { action, id } = body;
    const paying = action === 'pay' || action === 'unpay';
    if (!paying && action !== 'save' && action !== 'remove') return fail('Nothing to change.');
    if (access === 'see') return fail('You can see bills but not change them.', 403);
    if (!paying && access !== 'manage') return fail('You can pay bills but not change them.', 403);

    const newId = crypto.randomUUID();
    const today = getMaldivesDateKey();
    const item = budget !== null && action === 'pay' ? crypto.randomUUID() : undefined;
    const checked = billChange(body, me.name, today, newId, item);
    if ('error' in checked) return fail(checked.error);

    const shown = budget === null ? [] : (await readBills(month, budget)).bills;
    if (item && budget !== null) {
      // First, so a bill never says it is paid before its item is there.
      const next = checked.change(shown);
      if (typeof next === 'string') return fail(next);
      const bill = next.find((other) => other.id === id);
      const { error } = await getSupabaseAdmin()
        .from('homekart_entries')
        .insert({
          id: item,
          env_key: budget,
          month_key: month,
          items: bill?.name,
          amount: bill?.paid?.amount,
          // As with other spending, only a day in that month is kept.
          entry_date: today.startsWith(month) ? today : null,
        });
      if (error) throw new Error(error.message);
    }

    // Without its item a bill is not paid, so this can stop at any point.
    const old = action === 'unpay' && shown.find((bill) => bill.id === id)?.paid?.entry;
    if (old) await removeItem(old);

    let saved: Bill[] = [];
    const save = () =>
      changeBills(
        month,
        (bills) => {
          const next = checked.change(bills);
          if (typeof next !== 'string') saved = next;
          return next;
        },
        budget
      );
    const problem = await save().catch(async (err) => {
      if (item) await removeItem(item);
      throw err;
    });
    if (problem) {
      // Someone else paid it at the same moment.
      if (item) await removeItem(item);
      return fail(problem);
    }

    const bill = action === 'pay' ? saved.find((other) => other.id === id) : undefined;
    if (bill?.paid) {
      const { origin } = req.nextUrl;
      const paid = { name: bill.name, amount: bill.paid.amount };
      if (budget !== null && item) {
        await saveRecorder(budget, [item], me.id, await getPeople(req));
        const entries = [{ items: paid.name, amount: paid.amount }];
        after(() => alertIfNearBudget(budget, origin));
        after(() =>
          notifyHomeEntries({ by: me.id, envKey: budget, monthKey: month, entries, origin })
        );
      } else after(() => notifyBillPaid(me, paid, origin));
    }
    const added = action === 'save' && id === undefined;
    return NextResponse.json({ ok: true, ...(added ? { id: newId } : {}) });
  } catch (err) {
    console.error('Changing bills failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
