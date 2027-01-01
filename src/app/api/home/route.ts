import { after, NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { changeBills, readBills } from '@/lib/bills';
import { resetBudgetAlert } from '@/lib/budget';
import { readLastMonth } from '@/lib/home-month';
import { changePlan, clearPlan, readPlan } from '@/lib/home-plan';
import { homeChange, homeData, inHome, settleHow } from '@/lib/home-rules';
import { homeBudgetStart } from '@/lib/month-store';
import { clearParts, forgetPart, readPartStates, sendParts } from '@/lib/parts';
import { budgetRole } from '@/lib/people';
import { canSeeHome } from '@/lib/people-types';
import {
  fetchAllRows,
  getMaldivesDateKey,
  getMaldivesMonthKey,
  getSupabaseAdmin,
} from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * What each person has spent this month against their budget, for admins and
 * managers. Totals only: entries stay private, and separate budgets and people
 * with the Separate role are left out.
 */
export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const monthKey = req.nextUrl.searchParams.get('month') || getMaldivesMonthKey();
  if (!MONTH.test(monthKey)) {
    return NextResponse.json({ error: 'Choose a month.' }, { status: 400 });
  }

  try {
    const me = await getPerson(req);
    if (!me || !canSeeHome(me.role)) {
      return NextResponse.json(
        { error: 'Home is for admins and managers.', code: 'not_your_list' },
        { status: 403 }
      );
    }
    const everyone = await getPeople(req);
    const people = everyone.filter(inHome);
    const ids = people.map((person) => person.id);
    const supabase = getSupabaseAdmin();
    const [rows, plan, { bills }, last] = await Promise.all([
      fetchAllRows((from, to) =>
        supabase
          .from('homekart_entries')
          .select('env_key, amount')
          .in('env_key', ids)
          .eq('month_key', monthKey)
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      readPlan(monthKey, people),
      readBills(monthKey),
      readLastMonth(monthKey, getMaldivesMonthKey(), people),
    ]);

    const spent = new Map<string, { total: number; count: number }>();
    for (const row of rows) {
      const sum = spent.get(row.env_key) ?? { total: 0, count: 0 };
      sum.total += Number(row.amount || 0);
      sum.count += 1;
      spent.set(row.env_key, sum);
    }

    const data = homeData({
      month: monthKey,
      start: homeBudgetStart(),
      today: getMaldivesDateKey(),
      people,
      spent,
      plan,
      bills,
      last,
    });
    const separate = everyone
      .filter((person) => person.active && !inHome(person))
      .map((person) => person.name);
    const parts = data.starts ? {} : await readPartStates(monthKey, plan, everyone);
    const roles = Object.fromEntries(
      everyone.filter(inHome).map((person) => [person.id, budgetRole(person, person.id, everyone)])
    );
    return NextResponse.json({ ...data, separate, parts, roles });
  } catch (err) {
    console.error('Loading Home failed', err);
    return NextResponse.json({ error: 'Could not load Home.' }, { status: 500 });
  }
}

/** Changes what is collected or given out in a month, for admins and managers. */
export async function POST(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  const body = await req.json().catch(() => null);
  if (typeof body?.month !== 'string' || !MONTH.test(body.month)) return fail('Choose a month.');

  try {
    const me = await getPerson(req);
    if (!me || !canSeeHome(me.role)) return fail('Home is for admins and managers.', 403);
    if (!me.canRecord) return fail('You can look at Home but not change it.', 403);
    if (body.month < homeBudgetStart()) return fail('The home budget had not started yet.');
    const people = await getPeople(req);
    if (body.action === 'send_parts') {
      const result = await sendParts(body.month, me, people, req.nextUrl.origin);
      if (typeof result === 'string') return fail(result);
      after(result);
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'reset') {
      // First, so a message about money sent can't outlive the budget it was for.
      await clearParts(body.month);
      await clearPlan(body.month);
      if (body.bills === true) {
        const problem = await changeBills(body.month, (bills) =>
          bills.map((bill) => ({ ...bill, paid: null }))
        );
        if (problem) return fail(problem);
      }
      after(() => Promise.all(people.filter(inHome).map(({ id }) => resetBudgetAlert(id))));
      return NextResponse.json({ ok: true });
    }
    const last = settleHow(body)
      ? await readLastMonth(body.month, getMaldivesMonthKey(), people)
      : null;
    const checked = homeChange(body, people, last, crypto.randomUUID());
    if ('error' in checked) return fail(checked.error, checked.status);
    const problem = await changePlan(body.month, people, checked.change);
    if (problem) return fail(problem);
    if (body.action === 'remove_share') await forgetPart(body.month, String(body.id));
    if (body.action === 'give' || body.action === 'member') {
      after(() => resetBudgetAlert(body.id));
    }
    if (body.action === 'setup') {
      after(() => Promise.all(people.filter(inHome).map(({ id }) => resetBudgetAlert(id))));
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Changing Home failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
