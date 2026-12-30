import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { markInboxRead, markInboxSeen, readInbox } from '@/lib/inbox';

export const dynamic = 'force-dynamic';

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** The signed-in person's own messages, and nobody else's. */
export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  try {
    const me = await getPerson(req);
    if (!me) return fail('Sign in first.', 401);
    return NextResponse.json(await readInbox(me, await getPeople(req)));
  } catch (err) {
    console.error('Loading the inbox failed', err);
    return fail('Could not load your inbox.', 500);
  }
}

const MAX_MARKS = 500;
const isMark = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w@:.-]{1,120}$/.test(value);

/** Marks some messages as read, or everything up to a time. */
export async function POST(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const until = Date.parse(body?.until);
  const marks: string[] = Array.isArray(body?.read) ? body.read.filter(isMark) : [];
  if (marks.length > MAX_MARKS || (marks.length === 0 && Number.isNaN(until)))
    return fail('Nothing to change.');
  try {
    const me = await getPerson(req);
    if (!me) return fail('Sign in first.', 401);
    if (marks.length > 0) {
      await markInboxRead(me.id, marks);
      return NextResponse.json({ ok: true });
    }
    // Never past now, or later messages would not count as new.
    await markInboxSeen(me.id, new Date(Math.min(until, Date.now())).toISOString());
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Marking the inbox as read failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
