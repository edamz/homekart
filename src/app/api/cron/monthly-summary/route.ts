import { NextRequest, NextResponse } from 'next/server';
import { safeEqual } from '@/lib/access';
import { claimValue, getMonthTotal } from '@/lib/budget';
import { sendHomeSummary } from '@/lib/home-notices';
import { saveToInbox } from '@/lib/inbox-store';
import { activeLists, findBudget, peopleOf, readPeople, type Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { notifyEnv } from '@/lib/push';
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

async function sendSummary(
  envKey: EnvKey,
  month: string,
  origin: string,
  people: Person[]
): Promise<void> {
  const before = shiftMonth(month, -1);
  const [current, previous] = await Promise.all([
    getMonthTotal(envKey, month),
    getMonthTotal(envKey, before),
  ]);
  if (current.count === 0) return;
  if (!(await claimValue(`${envKey}:month_summary`, month, (sent) => sent !== month))) return;

  const diff = Math.round((current.total - previous.total) * 100) / 100;
  const comparison =
    previous.count === 0
      ? ''
      : diff === 0
        ? ` Same as ${monthName(before)}.`
        : ` ${Math.abs(diff).toLocaleString('en-US')} ${diff < 0 ? 'less' : 'more'} than ${monthName(before)}.`;
  const budget = findBudget(envKey, people);
  const message = {
    title: `${budget ? `${budget.name}, ` : ''}${monthName(month)}: ${current.total.toLocaleString('en-US')} spent`,
    body: `${current.count} ${current.count === 1 ? 'entry' : 'entries'}.${comparison}`,
    url: `/?list=${envKey}&tab=export&month=${month}`,
  };
  await Promise.all([
    notifyEnv(envKey, message, origin),
    saveToInbox(peopleOf(envKey, people), { ...message, kind: 'month', about: { list: envKey } }),
  ]);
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
    const people = await readPeople();
    const lists = people.length > 0 ? activeLists(people) : ['mine'];
    const { origin } = req.nextUrl;
    await Promise.all([
      ...lists.map((envKey) => sendSummary(envKey, month, origin, people)),
      ...(people.length > 0 ? [sendHomeSummary(month, people, origin)] : []),
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Monthly summary failed', err);
    return NextResponse.json({ error: 'Summary failed.' }, { status: 500 });
  }
}
