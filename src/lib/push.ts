import { figure, round } from '@/lib/money';
import { inHome } from '@/lib/home-rules';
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
import { billsAccess } from '@/lib/bills';
import { readHomeInfo, readHomeListSince } from '@/lib/home-list';
import { saveToInbox, type Note } from '@/lib/inbox-store';
import { canOpen, findBudget, listName, peopleOf, readPeople, type Person } from '@/lib/people';
import { HOME_PUSH, HOME_TO_BUY, partnerOf, type EnvKey } from '@/lib/people-types';
import { getMaldivesDateKey, getMaldivesMonthKey, getSupabaseAdmin } from '@/lib/supabase';
import type { Trip } from '@/lib/trip-types';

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

interface PushRow {
  key: string;
  value: string;
}

async function readRows(envKey: EnvKey): Promise<PushRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .like('key', `push:${envKey}:%`);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Who is signed in on a device, unless they were signed out or turned off since. */
function personOn(stored: StoredSubscription, people: Person[]): Person | null {
  const person = people.find((other) => other.id === stored.person?.id);
  return person?.active && personTag(person, 'push') === stored.person?.tag ? person : null;
}

/** Sends to each device `allow` accepts, and forgets devices that no longer exist. */
async function sendToRows(
  rows: PushRow[],
  message: PushMessage,
  origin: string,
  allow: (stored: StoredSubscription, row: PushRow) => boolean
): Promise<void> {
  await Promise.all(
    rows.map(async (row) => {
      try {
        const stored: StoredSubscription = JSON.parse(row.value);
        if (allow(stored, row)) await sendPush(stored.subscription, message, origin);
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
}

/** Notifies devices signed up under a profile. Never throws: the change is already saved. */
export async function notifyEnv(
  envKey: EnvKey,
  message: PushMessage,
  origin: string
): Promise<void> {
  try {
    const rows = await readRows(envKey);
    if (rows.length === 0) return;

    const people = await readPeople();
    const { pin, shared } = await getMineAccess();
    const appTag = credentialTag('app', getAppPasscode());
    const mineTag = envKey === 'mine' && pin && !shared ? credentialTag('mine', pin) : null;

    await sendToRows(rows, message, origin, (stored) => {
      if (people.length > 0) {
        const person = personOn(stored, people);
        return person !== null && canOpen(person, envKey, people);
      }
      // Skip devices that have not entered the current passcode or PIN.
      return stored.appTag === appTag && (!mineTag || stored.mineTag === mineTag);
    });
  } catch (err) {
    console.error('Could not send notifications', err);
  }
}

const MAX_NAMED = 3;

/** Notifies people on the devices where they turned on Notifications. Never throws. */
export async function notifyPeople(
  ids: EnvKey[],
  message: PushMessage | ((id: EnvKey) => PushMessage),
  origin: string
): Promise<void> {
  try {
    const people = await readPeople();
    await Promise.all(
      ids.map(async (id) =>
        sendToRows(
          await readRows(id),
          typeof message === 'function' ? message(id) : message,
          origin,
          // Others who can open this person's list hear for themselves.
          (stored) => personOn(stored, people)?.id === id
        )
      )
    );
  } catch (err) {
    console.error('Could not send notifications', err);
  }
}

/**
 * Notifies one person once on each of their devices, whether they turned on
 * notifications there for their own list, for Home, or for `list`. Never throws.
 */
export async function notifyPerson(
  id: EnvKey,
  list: EnvKey,
  message: PushMessage,
  origin: string
): Promise<void> {
  try {
    const [people, ...signUps] = await Promise.all([
      readPeople(),
      ...[...new Set([id, HOME_PUSH, list])].map(readRows),
    ]);
    const devices = new Map<string, PushRow>();
    for (const row of signUps.flat()) {
      const device = row.key.split(':')[2];
      // One sign-up can be out of date while another on the same device still works.
      if (!devices.has(device) && personOn(JSON.parse(row.value), people)?.id === id) {
        devices.set(device, row);
      }
    }
    await sendToRows([...devices.values()], message, origin, () => true);
  } catch (err) {
    console.error('Could not send notifications', err);
  }
}

/** Tells everyone else in the home budget what was added to the Home To Buy list. */
export async function notifyHomeToBuy(
  by: EnvKey,
  added: string[],
  people: Person[],
  origin: string
): Promise<void> {
  const who = listName(by, people);
  const others = people
    .filter((person) => person.active && inHome(person) && person.id !== by)
    .map((person) => person.id);
  const message = (id: EnvKey) => ({
    title: `${who} added to the Home To Buy list`,
    body: added.join(', '),
    url: `/?list=${id}&tab=shop&shop=${HOME_TO_BUY}`,
  });
  await Promise.all([
    notifyPeople(others, message, origin),
    saveToInbox(others, (id) => ({
      ...message(id),
      kind: 'added',
      about: { list: id },
      added: { who, where: 'Home To Buy list', count: added.length, total: 0 },
    })),
  ]);
}

/** Whether someone may hear about the shared Home list. */
export async function canHearHome(person: Person | null): Promise<boolean> {
  return person !== null && inHome(person) && (await readHomeListSince()) !== null;
}

async function notifyHome(
  by: EnvKey,
  origin: string,
  makeMessage: (
    people: Person[],
    homeName: string
  ) => (PushMessage & Pick<Note, 'about' | 'kind' | 'added'>) | null,
  allow: (person: Person, people: Person[], device: string) => boolean
): Promise<void> {
  const [rows, { since, name }] = await Promise.all([readRows(HOME_PUSH), readHomeInfo()]);
  if (!since) return;
  const people = await readPeople();
  const made = makeMessage(people, name ?? 'Home');
  if (!made) return;
  const { title, body } = made;
  const url = '/?tab=home&view=list';
  // Nobody needs to hear about what they recorded themselves.
  const isFor = (person: Person, device: string) =>
    person.id !== by && inHome(person) && allow(person, people, device);
  await Promise.all([
    sendToRows(rows, { title, body, url }, origin, (stored, row) => {
      const person = personOn(stored, people);
      return person !== null && isFor(person, row.key.split(':')[2]);
    }),
    saveToInbox(
      people.filter((person) => isFor(person, '')).map((person) => person.id),
      { ...made, url }
    ),
  ]);
}

/**
 * Tells the others in one budget what someone added to it: in their inboxes, and
 * on the devices where they turned on its notifications.
 */
async function tellBudget({
  id,
  name,
  about,
  url,
  by,
  members,
  people,
  body,
  count,
  total,
  origin,
}: {
  id: string;
  name: string;
  about: Note['about'];
  url: string;
  by: EnvKey;
  members: EnvKey[];
  people: Person[];
  body: string;
  count: number;
  total: number;
  origin: string;
}): Promise<void> {
  const who = listName(by, people);
  const others = members.filter((other) => other !== by);
  const message = { title: `${who} added to ${name}`, body, url };
  await Promise.all([
    saveToInbox(others, {
      ...message,
      kind: 'added',
      about,
      added: { who, where: name, count, total },
    }),
    sendToRows(await readRows(id), message, origin, (stored) => {
      const person = personOn(stored, people);
      return person !== null && others.includes(person.id);
    }),
  ]);
}

/** Sends to everyone in a short-term budget who turned its notifications on. */
export async function notifyTrip(trip: Trip, message: PushMessage, origin: string): Promise<void> {
  const [rows, people] = await Promise.all([readRows(trip.id), readPeople()]);
  await sendToRows(rows, message, origin, (stored) => {
    const person = personOn(stored, people);
    return person !== null && trip.members.includes(person.id);
  });
}

/** Tells the others in a short-term budget what someone spent. Never throws. */
export async function notifyTripAdded(
  trip: Trip,
  by: EnvKey,
  { items, amount, date }: { items: string; amount: number; date: string },
  origin: string
): Promise<void> {
  // Filling in earlier days isn't news.
  if (date < getMaldivesDateKey(new Date(Date.now() - 24 * 60 * 60 * 1000))) return;
  try {
    await tellBudget({
      id: trip.id,
      name: trip.name,
      about: { trip: trip.id },
      url: `/?trip=${trip.id}`,
      by,
      members: trip.members,
      people: await readPeople(),
      body: `${items} — ${figure(amount)}`,
      count: 1,
      total: amount,
      origin,
    });
  } catch (err) {
    console.error('Could not tell the others in a short-term budget', err);
  }
}

/** Tells the others in the home budget what someone recorded. Never throws. */
export async function notifyHomeEntries({
  by,
  envKey,
  monthKey,
  entries,
  origin,
  alreadyTold = false,
}: {
  /** Who recorded it, which may not be whose list it is in. */
  by: EnvKey;
  envKey: EnvKey;
  monthKey: string;
  entries: Array<{ items: string; amount: number }>;
  origin: string;
  /** Devices signed up for this list were just told, so don't tell them twice. */
  alreadyTold?: boolean;
}): Promise<void> {
  // Filling in an earlier month isn't news.
  if (entries.length === 0 || monthKey !== getMaldivesMonthKey()) return;
  try {
    const told = new Set(
      alreadyTold ? (await readRows(envKey)).map((row) => row.key.split(':')[2]) : []
    );
    const total = round(entries.reduce((sum, entry) => sum + entry.amount, 0));
    const named = entries.slice(0, MAX_NAMED).map((entry) => entry.items);
    const more = entries.length - named.length;
    const body = `${named.join(', ')}${more > 0 ? ` and ${more} more` : ''} — ${figure(total)}`;
    const everyone = await readPeople();
    const budget = findBudget(envKey, everyone);
    if (budget) {
      await tellBudget({
        id: envKey,
        name: budget.name,
        about: { list: envKey },
        url: `/?list=${envKey}`,
        by,
        members: peopleOf(envKey, everyone),
        people: everyone,
        body,
        count: entries.length,
        total,
        origin,
      });
      return;
    }
    await notifyHome(
      by,
      origin,
      (people, homeName) => {
        const owner = people.find((person) => person.id === envKey);
        // Separate budgets stay private.
        if (!owner || !inHome(owner)) return null;
        const where = by === envKey ? homeName : `${owner.name}'s spending`;
        const who = listName(by, people);
        return {
          title: `${who} added to ${where}`,
          body,
          kind: 'added',
          about: { home: true },
          added: {
            who,
            where,
            count: entries.length,
            total,
          },
        };
      },
      (person, people, device) => !(told.has(device) && canOpen(person, envKey, people))
    );
  } catch (err) {
    console.error('Could not send Home notifications', err);
  }
}

/** Tells the others who may see bills that one was paid. Never throws. */
export async function notifyBillPaid(
  by: Person,
  bill: { name: string; amount: number },
  origin: string
): Promise<void> {
  try {
    await notifyHome(
      by.id,
      origin,
      () => ({
        title: `${by.name} paid a bill`,
        body: `${bill.name} — ${figure(bill.amount)}`,
        kind: 'bill',
        about: { home: true, bills: true },
      }),
      (person) => billsAccess(person) !== 'none'
    );
  } catch (err) {
    console.error('Could not send Home notifications', err);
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
  const who = listName(addedBy, people);
  const message = {
    title: `${who} added to ${list.name}`,
    body: added.join(', '),
    url: `/?list=${other}&tab=shop&shop=${list.id}`,
  };
  await Promise.all([
    notifyEnv(other, message, origin),
    saveToInbox([other], {
      ...message,
      kind: 'added',
      about: { list: other },
      added: { who, where: `${list.name}, To Buy`, count: added.length, total: 0 },
    }),
  ]);
}
