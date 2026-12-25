import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { canSeeHome, type HomePerson } from '@/lib/people-types';
import { fetchAllRows, getMaldivesMonthKey, getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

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
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
    return NextResponse.json({ error: 'Choose a month.' }, { status: 400 });
  }

  try {
    const me = await getPerson(req);
    if (!me || !canSeeHome(me.role)) {
      return NextResponse.json({ error: 'Home is for admins and managers.' }, { status: 403 });
    }
    const people = (await getPeople(req)).filter((person) => person.role !== 'separate');
    const ids = people.map((person) => person.id);
    const supabase = getSupabaseAdmin();
    const [rows, budgets] = await Promise.all([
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
      supabase
        .from('homekart_settings')
        .select('key, value')
        .in(
          'key',
          ids.map((id) => `${id}:monthly_budget`)
        ),
    ]);
    if (budgets.error) throw new Error(budgets.error.message);

    const spent = new Map<string, { total: number; count: number }>();
    for (const row of rows) {
      const sum = spent.get(row.env_key) ?? { total: 0, count: 0 };
      sum.total += Number(row.amount || 0);
      sum.count += 1;
      spent.set(row.env_key, sum);
    }
    const amounts = new Map((budgets.data ?? []).map((row) => [row.key, Number(row.value)]));

    const result: HomePerson[] = people
      .map((person) => ({
        id: person.id,
        name: person.name,
        color: person.color,
        active: person.active,
        total: round(spent.get(person.id)?.total ?? 0),
        count: spent.get(person.id)?.count ?? 0,
        budget: amounts.get(`${person.id}:monthly_budget`) || 0,
      }))
      // Someone turned off still counts in months they spent in.
      .filter((person) => person.active || person.count > 0);
    return NextResponse.json({ month: monthKey, people: result });
  } catch (err) {
    console.error('Loading Home failed', err);
    return NextResponse.json({ error: 'Could not load Home.' }, { status: 500 });
  }
}
