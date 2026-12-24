import { NextRequest, NextResponse } from 'next/server';
import {
  claimAttempt,
  clearAttempts,
  clearMineCookie,
  denyApp,
  getAppPasscode,
  getMineAccess,
  grantCookie,
  isAppUnlocked,
  isMineLocked,
  renewAppCookie,
  safeEqual,
} from '@/lib/access';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isAppUnlocked(req)) {
    return NextResponse.json({ app_locked: true, mine_locked: true });
  }
  try {
    const res = NextResponse.json({ app_locked: false, mine_locked: await isMineLocked(req) });
    // The app calls this each time it opens, so a device in use stays unlocked.
    renewAppCookie(req, res);
    return res;
  } catch {
    return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (body?.lock_mine === true) {
    const res = NextResponse.json({ ok: true });
    clearMineCookie(res);
    return res;
  }

  const scope = typeof body?.passcode === 'string' ? 'app' : 'mine';
  const guess = scope === 'app' ? body.passcode : body?.pin;
  if (typeof guess !== 'string') {
    return NextResponse.json({ error: 'Missing passcode or PIN.' }, { status: 400 });
  }

  if (scope === 'mine') {
    const denied = denyApp(req);
    if (denied) return denied;
  }

  try {
    const expected = scope === 'app' ? getAppPasscode() : (await getMineAccess()).pin;
    if (!expected) return NextResponse.json({ ok: true });

    if (!(await claimAttempt(scope))) {
      return NextResponse.json(
        { error: 'Too many attempts. Try again in 15 minutes.' },
        { status: 429 }
      );
    }
    if (!safeEqual(guess.trim(), expected)) {
      return NextResponse.json(
        { error: scope === 'app' ? 'Incorrect passcode' : 'Incorrect PIN' },
        { status: 400 }
      );
    }

    await clearAttempts(scope);
    const res = NextResponse.json({ ok: true });
    grantCookie(res, scope, expected);
    return res;
  } catch {
    return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
  }
}
