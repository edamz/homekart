import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { billsAccess } from '@/lib/bills';
import { readHomeTrends } from '@/lib/home-month';
import { canSeeHome } from '@/lib/people-types';

export const dynamic = 'force-dynamic';

/** The home budget over the last months, for admins and managers. Totals only. */
export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const month = req.nextUrl.searchParams.get('month') ?? '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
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
    // Which bills they are needs its own permission.
    const seesBills = billsAccess(me) !== 'none';
    return NextResponse.json(await readHomeTrends(month, await getPeople(req), seesBills));
  } catch (err) {
    console.error('Loading the home trends failed', err);
    return NextResponse.json({ error: 'Could not load trends.' }, { status: 500 });
  }
}
