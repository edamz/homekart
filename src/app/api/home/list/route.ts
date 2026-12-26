import { inHome } from '@/lib/home-rules';
import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { billsAccess, readBills } from '@/lib/bills';
import { readHomeListSince } from '@/lib/home-list';
import type { HomeListItem } from '@/lib/people-types';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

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

  try {
    const [me, since] = await Promise.all([getPerson(req), readHomeListSince()]);
    if (!me || !inHome(me) || !since) {
      // This code makes the app check again what the person may open.
      return NextResponse.json(
        { error: 'The Home list is not open to you.', code: 'not_your_list' },
        { status: 403 }
      );
    }
    const people = (await getPeople(req)).filter(inHome);
    const supabase = getSupabaseAdmin();
    const [rows, bills] = await Promise.all([
      fetchAllRows((from, to) =>
        supabase
          .from('homekart_entries')
          .select('id, env_key, items, amount, entry_date, created_at')
          .in(
            'env_key',
            people.map((person) => person.id)
          )
          .eq('month_key', month)
          .gte('created_at', since)
          .is('deleted_at', null)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      billsAccess(me) === 'none' ? [] : readBills(month).then((result) => result.bills),
    ]);

    const entries = rows
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .map(
        (row): HomeListItem => ({
          id: row.id,
          person: row.env_key,
          items: row.items,
          amount: Number(row.amount || 0),
          date: row.entry_date ?? getMaldivesDateKey(new Date(row.created_at)),
        })
      );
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
    return NextResponse.json({ error: 'Could not load the Home list.' }, { status: 500 });
  }
}
