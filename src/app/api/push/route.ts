import { NextRequest, NextResponse } from 'next/server';
import { denyApp, denyEnv } from '@/lib/access';
import {
  getVapidKeys,
  parseSubscription,
  removeSubscription,
  saveSubscription,
  sendPush,
} from '@/lib/push';

// Notifications cover Adam's list only, so signing up needs access to it.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const denied = denyApp(req);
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
  const denied = denyApp(req, true) ?? (await denyEnv(req, 'mine'));
  if (denied) return denied;

  const subscription = parseSubscription(body?.subscription);
  if (!subscription) {
    return NextResponse.json({ error: 'Unsupported notification service.' }, { status: 400 });
  }

  try {
    if (body.confirm === true) {
      // Goes through the real push service, so "on" means it actually works.
      await sendPush(
        subscription,
        {
          title: 'HomeKart notifications are on',
          body: "You'll hear about Shortcut entries, your budget and each month's total.",
        },
        req.nextUrl.origin
      );
    }
    await saveSubscription(req, subscription);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Push sign-up failed', err);
    return NextResponse.json({ error: 'Could not turn on notifications.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const denied = denyApp(req, true);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (typeof body?.endpoint !== 'string') {
    return NextResponse.json({ error: 'Missing endpoint.' }, { status: 400 });
  }
  try {
    await removeSubscription(body.endpoint);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not turn off notifications.' }, { status: 500 });
  }
}
