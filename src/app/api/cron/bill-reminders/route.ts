import { NextRequest, NextResponse } from 'next/server';
import { safeEqual } from '@/lib/access';
import { remindAboutBills } from '@/lib/bill-reminders';
import { remindAboutCollection, remindAboutNewMonth } from '@/lib/home-notices';
import { clearOldNotes } from '@/lib/inbox-store';
import { readPeople } from '@/lib/people';
import { getMaldivesDateKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MORNING_HOUR = 8;

/**
 * Bills due or overdue, shares still to collect, and a new month's budget to check.
 * Called by Vercel every day at 9am Maldives time (see vercel.json). It returns
 * no data and sends at most once a day, so it is safe without a secret, but
 * CRON_SECRET is checked when set.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && !safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // Without a secret anyone could call this, but not to wake people at night.
  const hour = (new Date().getUTCHours() + 5) % 24;
  if (hour < MORNING_HOUR) return NextResponse.json({ ok: true });

  try {
    // The home budget needs personal sign-ins.
    const people = await readPeople();
    if (people.length > 0) {
      const today = getMaldivesDateKey();
      const results = await Promise.allSettled([
        remindAboutBills(today, people, req.nextUrl.origin),
        remindAboutCollection(today, people, req.nextUrl.origin),
        remindAboutNewMonth(today, people, req.nextUrl.origin),
        clearOldNotes(),
      ]);
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) throw failed.reason;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Bill reminders failed', err);
    return NextResponse.json({ error: 'Reminders failed.' }, { status: 500 });
  }
}
