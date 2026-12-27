import { after, NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { inHome } from '@/lib/home-rules';
import { answerPart, readMyParts } from '@/lib/parts';
import { getMaldivesDateKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** The signed-in person's own part of the home budget, and nobody else's. */
export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  try {
    const me = await getPerson(req);
    if (!me || !inHome(me)) return NextResponse.json({ parts: [] });
    const parts = await readMyParts(me, getMaldivesDateKey(), await getPeople(req));
    return NextResponse.json({ parts });
  } catch (err) {
    console.error('Loading a part failed', err);
    return fail('Could not load your part.', 500);
  }
}

/** They say they sent it, or have seen it. Someone who can only look may answer for themselves. */
export async function POST(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (typeof body?.month !== 'string' || !MONTH.test(body.month)) return fail('Choose a month.');
  try {
    const me = await getPerson(req);
    if (!me || !inHome(me)) return fail('You are not in the home budget.', 403);
    const { origin } = req.nextUrl;
    const result = await answerPart(me, body.month, body.at, await getPeople(req), origin);
    if (typeof result === 'string') return fail(result);
    after(result);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Answering a part failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
