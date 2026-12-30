import { inHome } from '@/lib/home-rules';
import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp, requireList } from '@/lib/access';
import { billsAccess, readBills } from '@/lib/bills';
import { readHomeListSince } from '@/lib/home-list';
import { findBudget, peopleOf } from '@/lib/people';
import type { EnvKey, HomeListItem } from '@/lib/people-types';
import { recorders } from '@/lib/recorders';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

type Row = {
  id: string;
  env_key: string;
  items: string;
  amount: number;
  entry_date: string | null;
  created_at: string;
};

/** A month's items in these lists, the newest first. */
async function readItems(lists: EnvKey[], month: string, since?: string): Promise<Row[]> {
  const rows = await fetchAllRows<Row>((from, to) => {
    const query = getSupabaseAdmin()
      .from('homekart_entries')
      .select('id, env_key, items, amount, entry_date, created_at')
      .in('env_key', lists)
      .eq('month_key', month);
    return (since ? query.gte('created_at', since) : query)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, to);
  });
  return rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

const toItem = (row: Row): HomeListItem => ({
  id: row.id,
  person: row.env_key,
  items: row.items,
  amount: Number(row.amount || 0),
  date: row.entry_date ?? getMaldivesDateKey(new Date(row.created_at)),
});

/** The same for a separate budget, where paid bills are items like any other. */
async function budgetList(req: NextRequest, budget: EnvKey, month: string) {
  const denied = await requireList(req, budget);
  if (denied) return denied;
  const everyone = await getPeople(req);
  const found = findBudget(budget, everyone);
  if (!found || found.everyonesOff) {
    return NextResponse.json(
      { error: 'Everyone’s spending is not open to you.', code: 'not_your_list' },
      { status: 403 }
    );
  }
  const rows = await readItems([budget], month);
  const by = await recorders.read(rows.map((row) => row.id));
  const ids = new Set([...peopleOf(budget, everyone), ...by.values()]);
  return NextResponse.json({
    month,
    since: null,
    people: everyone
      .filter((person) => ids.has(person.id))
      .map(({ id, name, color }) => ({ id, name, color })),
    items: rows
      .map((row) => ({ ...toItem(row), person: by.get(row.id) ?? null }))
      .sort((a, b) => b.date.localeCompare(a.date)),
  });
}

/**
 * What everyone in the home budget recorded in a month, for everyone in it.
 * Separate budgets and people with the Separate role are left out. Paid bills
 * are included for those who may see bills.
 */
export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const month = req.nextUrl.searchParams.get('month') ?? '';
  if (!MONTH.test(month)) return NextResponse.json({ error: 'Choose a month.' }, { status: 400 });
  const budget = req.nextUrl.searchParams.get('list');

  try {
    if (budget) return await budgetList(req, budget, month);
    const [me, since] = await Promise.all([getPerson(req), readHomeListSince()]);
    if (!me || !inHome(me) || !since) {
      // This code makes the app check again what the person may open.
      return NextResponse.json(
        { error: 'Everyone’s spending is not open to you.', code: 'not_your_list' },
        { status: 403 }
      );
    }
    const people = (await getPeople(req)).filter(inHome);
    const [rows, bills] = await Promise.all([
      readItems(
        people.map((person) => person.id),
        month,
        since
      ),
      billsAccess(me) === 'none' ? [] : readBills(month).then((result) => result.bills),
    ]);
    const entries = rows.map(toItem);
    const paid = bills.flatMap((bill): HomeListItem[] =>
      bill.paid
        ? [
            {
              id: bill.id,
              person: null,
              items: bill.name,
              amount: bill.paid.amount,
              date: bill.paid.on,
              paid_by: bill.paid.by,
            },
          ]
        : []
    );
    return NextResponse.json({
      month,
      since: getMaldivesDateKey(new Date(since)),
      people: people.map(({ id, name, color }) => ({ id, name, color })),
      // Newest day first. The sort keeps the newest entry first within a day.
      items: [...entries, ...paid].sort((a, b) => b.date.localeCompare(a.date)),
    });
  } catch (err) {
    console.error('Loading the Home list failed', err);
    return NextResponse.json({ error: 'Could not load everyone’s spending.' }, { status: 500 });
  }
}
