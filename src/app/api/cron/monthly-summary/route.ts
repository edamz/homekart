import { NextRequest, NextResponse } from 'next/server';
import { safeEqual } from '@/lib/access';
import { claimValue, getMineMonthTotal } from '@/lib/budget';
import { notifyMine } from '@/lib/push';
import { getMaldivesDateKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

function shiftMonth(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
}

function monthName(monthKey: string): string {
  return new Date(`${monthKey}-01T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  });
}

/**
 * Called by Vercel at 9am Maldives time on the 1st (see vercel.json). It returns
 * no data and sends at most once a month, so it is safe without a secret, but
 * CRON_SECRET is checked when set.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && !safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const today = getMaldivesDateKey();
  if (Number(today.slice(8)) > 3) return NextResponse.json({ ok: true });

  try {
    const month = shiftMonth(today.slice(0, 7), -1);
    const before = shiftMonth(month, -1);
    const [current, previous] = await Promise.all([
      getMineMonthTotal(month),
      getMineMonthTotal(before),
    ]);
    if (current.count === 0) return NextResponse.json({ ok: true });
    if (!(await claimValue('mine:month_summary', month, (sent) => sent !== month))) {
      return NextResponse.json({ ok: true });
    }

    const diff = Math.round((current.total - previous.total) * 100) / 100;
    const comparison =
      previous.count === 0
        ? ''
        : diff === 0
          ? ` Same as ${monthName(before)}.`
          : ` ${Math.abs(diff).toLocaleString('en-US')} ${diff < 0 ? 'less' : 'more'} than ${monthName(before)}.`;
    await notifyMine(
      {
        title: `${monthName(month)}: ${current.total.toLocaleString('en-US')} spent`,
        body: `${current.count} ${current.count === 1 ? 'entry' : 'entries'}.${comparison}`,
        url: `/?list=mine&tab=export&month=${month}`,
      },
      req.nextUrl.origin
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Monthly summary failed', err);
    return NextResponse.json({ error: 'Summary failed.' }, { status: 500 });
  }
}
