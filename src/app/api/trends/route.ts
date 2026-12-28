import { NextRequest, NextResponse } from 'next/server';
import { getPeople, requireApp, requireList } from '@/lib/access';
import { readBudgetsFor } from '@/lib/home-plan';
import { listTrends } from '@/lib/list-trends';
import { homeBudgetStart } from '@/lib/month-store';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';
import { monthsUpTo } from '@/lib/trends';

export const dynamic = 'force-dynamic';

/** One list over the last months. */
export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = (await requireApp(req)) ?? (await requireList(req, envKey));
  if (denied) return denied;

  const today = getMaldivesDateKey();
  const month = req.nextUrl.searchParams.get('month') || today.slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return NextResponse.json({ error: 'Choose a month.' }, { status: 400 });
  }
  const months = monthsUpTo(month);
  try {
    const [rows, budgets] = await Promise.all([
      fetchAllRows((from, to) =>
        getSupabaseAdmin()
          .from('homekart_entries')
          .select('month_key, items, amount, entry_date, created_at')
          .eq('env_key', envKey)
          .is('deleted_at', null)
          .in('month_key', months)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      readBudgetsFor(envKey, months, await getPeople(req)),
    ]);
    return NextResponse.json(
      listTrends({
        envKey,
        month,
        today,
        homeStarted: month >= homeBudgetStart(),
        entries: rows.map((row) => ({
          month_key: row.month_key,
          items: row.items,
          amount: Number(row.amount || 0),
          date: row.entry_date || getMaldivesDateKey(new Date(row.created_at)),
        })),
        budgets,
      })
    );
  } catch (err) {
    console.error('Loading trends failed', err);
    return NextResponse.json({ error: 'Could not load trends.' }, { status: 500 });
  }
}
