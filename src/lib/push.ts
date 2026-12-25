import { createHash } from 'crypto';
import * as webpush from 'web-push';
import { NextRequest } from 'next/server';
import {
  credentialTag,
  getAppPasscode,
  getMineAccess,
  getPeople,
  getPerson,
  hasMineCookie,
  personTag,
} from '@/lib/access';
import { canOpen, listName, readPeople } from '@/lib/people';
import { partnerOf, type EnvKey } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

const VAPID_KEY = 'push:vapid';
const SEND_TIMEOUT_MS = 5000;
// Only real push services, so the server cannot be told to call other addresses.
const PUSH_HOSTS =
  /^(?:.+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|.+\.notify\.windows\.com)$/;

interface StoredSubscription {
  subscription: webpush.PushSubscription;
  /** Which passcode and PIN the device had entered when it signed up. */
  appTag: string;
  mineTag: string | null;
  /** With personal sign-ins, who was signed in on the device. */
  person?: { id: EnvKey; tag: string };
}

export interface PushMessage {
  title: string;
  body: string;
  /** Where in the app a tap leads. */
  url?: string;
}

export function parseSubscription(raw: unknown): webpush.PushSubscription | null {
  const sub = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string') {
    return null;
  }
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.port || !PUSH_HOSTS.test(url.hostname)) return null;
  } catch {
    return null;
  }
  return { endpoint, keys: { p256dh, auth } };
}

function rowKey(envKey: EnvKey, endpoint: string): string {
  return `push:${envKey}:${createHash('sha256').update(endpoint).digest('hex').slice(0, 32)}`;
}

async function readVapidKeys(): Promise<webpush.VapidKeys | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', VAPID_KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? JSON.parse(data.value) : null;
}

/** The app's push identity, created once on first use. */
export async function getVapidKeys(): Promise<webpush.VapidKeys> {
  const existing = await readVapidKeys();
  if (existing) return existing;

  // If two requests race, the unique key lets one win and both use the winner.
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .insert({
      key: VAPID_KEY,
      value: JSON.stringify(webpush.generateVAPIDKeys()),
      updated_at: new Date().toISOString(),
    });
  const saved = await readVapidKeys();
  if (!saved) throw new Error(error?.message ?? 'Could not create push keys');
  return saved;
}

export async function saveSubscription(
  req: NextRequest,
  envKey: EnvKey,
  subscription: webpush.PushSubscription
): Promise<void> {
  const { pin } = await getMineAccess();
  const person = (await getPeople(req)).length > 0 ? await getPerson(req) : null;
  const stored: StoredSubscription = {
    subscription,
    ...(person ? { person: { id: person.id, tag: personTag(person, 'push') } } : {}),
    appTag: credentialTag('app', getAppPasscode()),
    mineTag: hasMineCookie(req, pin) ? credentialTag('mine', pin) : null,
  };
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .upsert(
      {
        key: rowKey(envKey, subscription.endpoint),
        value: JSON.stringify(stored),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
  if (error) throw new Error(error.message);
}

export async function removeSubscription(envKey: EnvKey, endpoint: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .delete()
    .eq('key', rowKey(envKey, endpoint));
  if (error) throw new Error(error.message);
}

export async function sendPush(
  subscription: webpush.PushSubscription,
  message: PushMessage,
  origin: string
): Promise<void> {
  const { publicKey, privateKey } = await getVapidKeys();
  await webpush.sendNotification(subscription, JSON.stringify(message), {
    vapidDetails: {
      subject: origin.startsWith('https://') ? origin : 'mailto:noreply@example.com',
      publicKey,
      privateKey,
    },
    TTL: 60 * 60 * 24,
    urgency: 'high',
    timeout: SEND_TIMEOUT_MS,
  });
}

/** Notifies devices signed up under a profile. Never throws: the change is already saved. */
export async function notifyEnv(
  envKey: EnvKey,
  message: PushMessage,
  origin: string
): Promise<void> {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .select('key, value')
      .like('key', `push:${envKey}:%`);
    if (error) throw new Error(error.message);
    if (!data?.length) return;

    const people = await readPeople();
    const { pin, shared } = await getMineAccess();
    const appTag = credentialTag('app', getAppPasscode());
    const mineTag = envKey === 'mine' && pin && !shared ? credentialTag('mine', pin) : null;

    await Promise.all(
      data.map(async (row) => {
        try {
          const stored: StoredSubscription = JSON.parse(row.value);
          if (people.length > 0) {
            // Skip devices whose person was signed out or can no longer open the list.
            const person = people.find((other) => other.id === stored.person?.id);
            if (!person?.active || personTag(person, 'push') !== stored.person?.tag) return;
            if (!canOpen(person, envKey, people)) return;
          } else if (stored.appTag !== appTag || (mineTag && stored.mineTag !== mineTag)) {
            // Skip devices that have not entered the current passcode or PIN.
            return;
          }
          await sendPush(stored.subscription, message, origin);
        } catch (err) {
          const status = err instanceof webpush.WebPushError ? err.statusCode : 0;
          if (status === 404 || status === 410) {
            await getSupabaseAdmin().from('homekart_settings').delete().eq('key', row.key);
          } else {
            console.error('Push failed', status || err);
          }
        }
      })
    );
  } catch (err) {
    console.error('Could not send notifications', err);
  }
}

/** Tells the other person what was added to a list they share. Never throws. */
export async function notifySharedList(
  addedBy: EnvKey,
  list: { id: string; name: string },
  added: string[],
  origin: string
): Promise<void> {
  const other = partnerOf(addedBy);
  if (!other) return;
  const people = await readPeople().catch(() => []);
  await notifyEnv(
    other,
    {
      title: `${listName(addedBy, people)} added to ${list.name}`,
      body: added.join(', '),
      url: `/?list=${other}&tab=shop&shop=${list.id}`,
    },
    origin
  );
}
