import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp, requireList } from '@/lib/access';
import { HOME_PUSH } from '@/lib/people-types';
import { parseEnvKey } from '@/lib/shortcut-auth';
import {
  canHearHome,
  getVapidKeys,
  parseSubscription,
  removeSubscription,
  saveSubscription,
  sendPush,
} from '@/lib/push';
import { isId, readTrip } from '@/lib/trips';

// Each device signs up under a profile, which needs access to that profile.
export const dynamic = 'force-dynamic';

/** A list, Home or a short-term budget. */
const readKey = (raw: unknown) => (isId(raw) ? raw : parseEnvKey(raw));

export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  try {
    return NextResponse.json({ public_key: (await getVapidKeys()).publicKey });
  } catch (err) {
    console.error('Push key setup failed', err);
    return NextResponse.json({ error: 'Could not set up notifications.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = readKey(body?.env_key);
  const forHome = envKey === HOME_PUSH;
  const forTrip = isId(envKey);
  const denied =
    (await requireApp(req, true)) ?? (forHome || forTrip ? null : await requireList(req, envKey));
  if (denied) return denied;

  const subscription = parseSubscription(body?.subscription);
  if (!subscription) {
    return NextResponse.json({ error: 'Unsupported notification service.' }, { status: 400 });
  }

  try {
    if (forHome && !(await canHearHome(await getPerson(req)))) {
      return NextResponse.json(
        { error: 'Everyone’s spending is not open to you.' },
        { status: 403 }
      );
    }
    if (forTrip) {
      const me = await getPerson(req);
      if (!me || !(await readTrip(envKey))?.members.includes(me.id)) {
        return NextResponse.json({ error: 'That budget was not found.' }, { status: 404 });
      }
    }
    if (body.confirm === true) {
      // Goes through the real push service, so "on" means it actually works.
      await sendPush(
        subscription,
        {
          title: 'HomeKart notifications are on',
          body: forHome
            ? "You'll hear when someone else adds to the home budget."
            : forTrip
              ? "You'll hear when someone else adds to this budget."
              : envKey === 'spouse' && (await getPeople(req)).length === 0
                ? "You'll hear when Adam adds to a shared To Buy list."
                : "You'll hear about what your Shortcuts add, shared To Buy lists, your budget and each month's total.",
        },
        req.nextUrl.origin
      );
    }
    await saveSubscription(req, envKey, subscription);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Push sign-up failed', err);
    return NextResponse.json({ error: 'Could not turn on notifications.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (typeof body?.endpoint !== 'string') {
    return NextResponse.json({ error: 'Missing endpoint.' }, { status: 400 });
  }
  try {
    await removeSubscription(readKey(body.env_key), body.endpoint);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not turn off notifications.' }, { status: 500 });
  }
}
