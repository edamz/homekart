import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { billsAccess } from '@/lib/bills';
import { readYear } from '@/lib/home-month';
import { homeBudgetStart } from '@/lib/month-store';
import { canSeeHome } from '@/lib/people-types';
import { getMaldivesMonthKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

/** The home budget month by month, for admins and managers. Totals only. */
export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const year = req.nextUrl.searchParams.get('year') ?? '';
  if (!/^\d{4}$/.test(year)) {
    return NextResponse.json({ error: 'Choose a year.' }, { status: 400 });
  }
  try {
    const me = await getPerson(req);
    if (!me || !canSeeHome(me.role)) {
      return NextResponse.json(
        { error: 'Home is for admins and managers.', code: 'not_your_list' },
        { status: 403 }
      );
    }
    const current = getMaldivesMonthKey();
    const { months, people, bills } = await readYear(year, current, await getPeople(req));
    return NextResponse.json({
      year,
      current,
      starts: homeBudgetStart(),
      months,
      people,
      // Which bills they are needs its own permission.
      bills: billsAccess(me) === 'none' ? null : bills,
    });
  } catch (err) {
    console.error('Loading the year failed', err);
    return NextResponse.json({ error: 'Could not load the year.' }, { status: 500 });
  }
}
