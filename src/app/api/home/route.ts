import { after, NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { billCost, isOverdue } from '@/lib/bill-dates';
import { readBills } from '@/lib/bills';
import { resetBudgetAlert } from '@/lib/budget';
import { findHolder, settle } from '@/lib/home-money';
import { readLastMonth } from '@/lib/home-month';
import { changePlan, inHome, readPlan } from '@/lib/home-plan';
import { homeBudgetStart } from '@/lib/month-store';
import { canSeeHome, type HomePerson, type HomeShare, type SettleHow } from '@/lib/people-types';
import {
  fetchAllRows,
  getMaldivesDateKey,
  getMaldivesMonthKey,
  getSupabaseAdmin,
} from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_SHARES = 20;
const MAX_AMOUNT = 1e9;
const round = (value: number) => Math.round(value * 100) / 100;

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
    const people = (await getPeople(req)).filter(inHome);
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

    const result: HomePerson[] = people
      .map((person) => ({
        id: person.id,
        name: person.name,
        color: person.color,
        active: person.active,
        total: round(spent.get(person.id)?.total ?? 0),
        count: spent.get(person.id)?.count ?? 0,
        budget: plan.gives[person.id] ?? 0,
      }))
      // Someone turned off still counts in months they spent in.
      .filter((person) => person.active || person.count > 0);
    const today = getMaldivesDateKey();
    return NextResponse.json({
      month: monthKey,
      people: result,
      // Set for a month before the home budget began.
      starts: monthKey < homeBudgetStart() ? homeBudgetStart() : null,
      estimate: plan.estimate ?? null,
      shares: plan.shares,
      // Whose budgets count too, even once they are turned off.
      gives: plan.gives,
      // The month these amounts are from, or null before the first ones.
      plan_from: plan.from,
      holder: findHolder(people)?.id ?? null,
      carry: plan.carry ?? null,
      last_month: last,
      // Totals only. Which bills they are needs its own permission.
      bills: {
        total: round(bills.reduce((sum, bill) => sum + billCost(bill), 0)),
        paid: round(bills.reduce((sum, bill) => sum + (bill.paid?.amount ?? 0), 0)),
        overdue: bills.filter((bill) => isOverdue(monthKey, bill, today)).length,
      },
    });
  } catch (err) {
    console.error('Loading Home failed', err);
    return NextResponse.json({ error: 'Could not load Home.' }, { status: 500 });
  }
}

/** 0 for an empty box, or null if it isn't a usable amount. */
function parseAmount(raw: unknown): number | null {
  const amount = Number(raw ?? 0);
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT ? round(amount) : null;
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
    const { id } = body;
    const name = String(body.name ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 30);
    const amount = parseAmount(body.amount);
    if (amount === null) return fail('Enter a valid amount.');
    const newId = crypto.randomUUID();
    const isMember = body.action === 'give' || body.action === 'member';
    const member = people.find((person) => person.id === id && inHome(person));
    const keep = parseAmount(body.keep);
    if (body.action === 'member' && keep === null) return fail('Enter a valid amount to keep.');

    if (isMember && !member) {
      return fail('That person is not in the home budget.', 404);
    }
    const { action } = body;
    // A month is settled as paid back, forwarded or short.
    const how: SettleHow | null =
      action === 'balance'
        ? 'short'
        : action === 'settle' && (body.how === 'pay' || body.how === 'forward')
          ? body.how
          : null;
    const extras: Record<string, number> = {};
    if (action === 'balance') {
      for (const [key, raw] of Object.entries(body.extras ?? {})) {
        const extra = parseAmount(raw);
        if (extra === null) return fail('Enter a valid amount.');
        extras[key] = extra;
      }
    }
    const last = how ? await readLastMonth(body.month, getMaldivesMonthKey(), people) : null;
    if (how && !last) return fail('There is nothing to settle from the month before.');
    if (last && last.left < 0 !== (how === 'short')) {
      return fail('The month before has changed. Check it again.');
    }
    const problem = await changePlan(body.month, people, (plan) => {
      if (body.action === 'estimate') return { ...plan, estimate: amount > 0 ? amount : undefined };
      if (body.action === 'member' && member) {
        const old = plan.shares.find((share) => share.id === id);
        const share = {
          id: member.id,
          name: member.name,
          amount,
          paid: (old?.paid ?? false) && amount + (old?.extra ?? 0) > (keep ?? 0),
          ...(old?.extra ? { extra: old.extra } : {}),
        };
        return {
          ...plan,
          shares: old
            ? plan.shares.map((other) => (other.id === id ? share : other))
            : [...plan.shares, share],
          gives: { ...plan.gives, [member.id]: keep ?? 0 },
        };
      }
      if (body.action === 'give') return { ...plan, gives: { ...plan.gives, [id]: amount } };

      if (action === 'unsettle') {
        // Nobody sends more or less any more. Left out of what is stored when undefined.
        return {
          ...plan,
          carry: undefined,
          shares: plan.shares.map((share) => ({
            ...share,
            extra: undefined,
            // What was marked sent is no longer the right amount.
            paid: share.paid && !share.extra,
          })),
        };
      }
      if (action === 'moved') {
        const { carry } = plan;
        if (!carry?.moves.some((move) => move.id === id))
          return 'That was changed. Check it again.';
        const moves = carry.moves.map((move) =>
          move.id === id ? { ...move, done: body.done === true } : move
        );
        return { ...plan, carry: { ...carry, moves } };
      }
      if (how && last) {
        const home = people.filter(inHome);
        const carry = settle(last, how, home, findHolder(home)?.id ?? null, plan.carry);
        const extraFor = (key: string) =>
          (how === 'short' ? extras[key] : how === 'forward' ? -(carry.back[key] ?? 0) : 0) ||
          undefined;
        const added = [...last.contributed, ...home]
          .filter(({ id: key }, index, all) => all.findIndex((other) => other.id === key) === index)
          .filter(({ id: key }) => extraFor(key) && !plan.shares.some((share) => share.id === key))
          .map(({ id: key, name: who }) => ({ id: key, name: who, amount: 0, paid: false }));
        return {
          ...plan,
          carry,
          shares: [...plan.shares, ...added].map((share: HomeShare) => {
            const extra = extraFor(share.id);
            // What was marked sent is no longer the right amount.
            return { ...share, extra, paid: share.paid && extra === share.extra };
          }),
        };
      }

      const current = plan.shares.find((share) => share.id === id);
      if (body.action === 'share') {
        if (!name) return 'Enter who pays.';
        const sameName = (share: { id: string; name: string }) =>
          share.id !== id && share.name.toLowerCase() === name.toLowerCase();
        if (plan.shares.some(sameName)) return 'There is already a share with that name.';
        if (id === undefined) {
          if (plan.shares.length >= MAX_SHARES) return 'That is as many shares as Home can hold.';
          return { ...plan, shares: [...plan.shares, { id: newId, name, amount, paid: false }] };
        }
      }
      if (!current) return 'That share was removed.';
      if (body.action === 'remove_share') {
        return { ...plan, shares: plan.shares.filter((share) => share.id !== id) };
      }
      if (body.action !== 'share' && body.action !== 'paid') return 'Nothing to change.';
      const next =
        body.action === 'share'
          ? { ...current, name, amount, paid: current.paid && amount + (current.extra ?? 0) > 0 }
          : { ...current, paid: body.paid === true && current.amount + (current.extra ?? 0) > 0 };
      return { ...plan, shares: plan.shares.map((share) => (share.id === id ? next : share)) };
    });
    if (problem) return fail(problem);
    if (isMember) after(() => resetBudgetAlert(id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Changing Home failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
