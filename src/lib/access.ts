import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { budgetRole, readPeople, type Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { hasValidApiKey, isAuthorizedWrite, parseEnvKey } from '@/lib/shortcut-auth';

type Scope = 'app' | 'mine';

const COOKIE_NAMES: Record<Scope, string> = {
  app: 'homekart_app',
  mine: 'homekart_mine',
};
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 days, in seconds
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

function sign(scope: Scope, expires: string, credential: string): string {
  const serverKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serverKey) throw new Error('Missing Supabase environment variables');
  // Including the credential means changing the passcode or PIN signs devices out.
  return createHmac('sha256', `homekart-cookie:${serverKey}`)
    .update(JSON.stringify([scope, expires, credential]))
    .digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const left = createHmac('sha256', 'compare').update(a).digest();
  const right = createHmac('sha256', 'compare').update(b).digest();
  return timingSafeEqual(left, right);
}

function hasCookie(req: NextRequest, scope: Scope, credential: string): boolean {
  const [expires, signature] = (req.cookies.get(COOKIE_NAMES[scope])?.value ?? '').split('.');
  if (!expires || !signature || !(Number(expires) > Date.now())) return false;
  return safeEqual(signature, sign(scope, expires, credential));
}

export function hasMineCookie(req: NextRequest, pin: string): boolean {
  return pin.length > 0 && hasCookie(req, 'mine', pin);
}

/** Identifies the current passcode or PIN without storing it. */
export function credentialTag(scope: Scope, credential: string): string {
  return sign(scope, 'push', credential);
}

export function grantCookie(res: NextResponse, scope: Scope, credential: string): void {
  const expires = String(Date.now() + COOKIE_MAX_AGE * 1000);
  res.cookies.set(COOKIE_NAMES[scope], `${expires}.${sign(scope, expires, credential)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  });
}

/** Restarts the 180 days for a device that already entered the current passcode. */
export function renewAppCookie(req: NextRequest, res: NextResponse): void {
  const passcode = getAppPasscode();
  if (passcode && hasCookie(req, 'app', passcode)) grantCookie(res, 'app', passcode);
}

export function clearMineCookie(res: NextResponse): void {
  res.cookies.set(COOKIE_NAMES.mine, '', { path: '/', maxAge: 0 });
}

export function getAppPasscode(): string {
  return (process.env.HOMEKART_PASSCODE ?? '').trim();
}

const PERSON_COOKIE = 'homekart_person';
const peopleByRequest = new WeakMap<NextRequest, Promise<Person[]>>();

/** Everyone with a personal sign-in, read once per request. Empty when that is off. */
export function getPeople(req: NextRequest): Promise<Person[]> {
  let people = peopleByRequest.get(req);
  if (!people) {
    people = readPeople();
    peopleByRequest.set(req, people);
  }
  return people;
}

/** Changes with the person's code, so a new code signs their devices out. */
export function personTag(person: Person, use: string): string {
  return sign('app', use, JSON.stringify(['person', person.id, person.codeHash]));
}

export function grantPersonCookie(res: NextResponse, person: Person): void {
  const expires = String(Date.now() + COOKIE_MAX_AGE * 1000);
  res.cookies.set(PERSON_COOKIE, `${person.id}.${expires}.${personTag(person, expires)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  });
}

export function clearPersonCookie(res: NextResponse): void {
  res.cookies.set(PERSON_COOKIE, '', { path: '/', maxAge: 0 });
}

const CHALLENGE_COOKIE = 'homekart_challenge';
const CHALLENGE_MAX_AGE = 5 * 60; // seconds

/** Remembers what a phone was asked to sign, so an old answer can't be used again. */
export function grantChallenge(res: NextResponse, use: string, challenge: string): void {
  const expires = String(Date.now() + CHALLENGE_MAX_AGE * 1000);
  const signature = sign('app', expires, JSON.stringify(['challenge', use, challenge]));
  res.cookies.set(CHALLENGE_COOKIE, `${challenge}.${expires}.${signature}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/passkey',
    maxAge: CHALLENGE_MAX_AGE,
  });
}

export function readChallenge(req: NextRequest, use: string): string | null {
  const [challenge, expires, signature] = (
    req.cookies.get(CHALLENGE_COOKIE)?.value ?? ''
  ).split('.');
  if (!challenge || !signature || !(Number(expires) > Date.now())) return null;
  const expected = sign('app', expires, JSON.stringify(['challenge', use, challenge]));
  return safeEqual(signature, expected) ? challenge : null;
}

export function clearChallenge(res: NextResponse): void {
  res.cookies.set(CHALLENGE_COOKIE, '', { path: '/api/passkey', maxAge: 0 });
}

/** Who is signed in on this device, or null. */
export async function getPerson(req: NextRequest): Promise<Person | null> {
  const [id, expires, signature] = (req.cookies.get(PERSON_COOKIE)?.value ?? '').split('.');
  if (!id || !signature || !(Number(expires) > Date.now())) return null;
  const person = (await getPeople(req)).find((other) => other.id === id);
  if (!person?.active || !safeEqual(signature, personTag(person, expires))) return null;
  return person;
}

export function isAppUnlocked(req: NextRequest): boolean {
  const passcode = getAppPasscode();
  return !passcode || hasValidApiKey(req) || hasCookie(req, 'app', passcode);
}

export async function getMineAccess(): Promise<{ pin: string; shared: boolean }> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .in('key', ['mine:pin', 'mine:is_mine_shared']);
  // Never treat a failed lookup as "no PIN set".
  if (error) throw new Error(error.message);

  const map = new Map((data ?? []).map((row) => [row.key, String(row.value ?? '')]));
  return {
    pin: (map.get('mine:pin') ?? '').trim(),
    shared: map.get('mine:is_mine_shared') === 'true',
  };
}

export async function isMineLocked(req: NextRequest): Promise<boolean> {
  if (hasValidApiKey(req)) return false;
  const { pin, shared } = await getMineAccess();
  return pin.length > 0 && !shared && !hasCookie(req, 'mine', pin);
}

function accessCheckFailed(err: unknown): NextResponse {
  console.error('Access check failed', err);
  return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
}

/** Whether this device may use the app at all. Returns an error response, or null when allowed. */
export async function requireApp(req: NextRequest, write = false): Promise<NextResponse | null> {
  try {
    if ((await getPeople(req)).length === 0) return denyHousehold(req, write);
    if (hasValidApiKey(req)) return null;
    const person = await getPerson(req);
    if (person?.mustChange) {
      return NextResponse.json(
        { error: 'Choose your own PIN first.', code: 'choose_code' },
        { status: 403 }
      );
    }
    if (person) return null;
    return NextResponse.json(
      { error: 'Sign in first.', code: 'signin_required' },
      { status: 401 }
    );
  } catch (err) {
    return accessCheckFailed(err);
  }
}

/** The household passcode, used while personal sign-ins are off. */
function denyHousehold(req: NextRequest, write: boolean): NextResponse | null {
  if (!isAppUnlocked(req)) {
    return NextResponse.json(
      { error: 'Passcode required.', code: 'passcode_required' },
      { status: 401 }
    );
  }
  // With a passcode, the signed cookie (or API key) has already proven access.
  if (write && !getAppPasscode() && !isAuthorizedWrite(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

/** Whether this device may open a list, and with `write`, change it. */
export async function requireList(
  req: NextRequest,
  envKey: EnvKey,
  write = false
): Promise<NextResponse | null> {
  try {
    const people = await getPeople(req);
    if (people.length === 0) {
      if (envKey === 'spouse') return null;
      if (envKey === 'mine') {
        if (!(await isMineLocked(req))) return null;
        return NextResponse.json({ error: 'PIN required.', code: 'mine_locked' }, { status: 403 });
      }
      return NextResponse.json({ error: 'That budget was not found.' }, { status: 404 });
    }

    if (hasValidApiKey(req)) return null;
    const person = await getPerson(req);
    const role = person && budgetRole(person, envKey, people);
    if (!role) {
      return NextResponse.json(
        { error: 'That budget is private.', code: 'not_your_list' },
        { status: 403 }
      );
    }
    if (write && role === 'viewer') {
      return NextResponse.json(
        { error: 'You can look at this budget but not change it.', code: 'read_only' },
        { status: 403 }
      );
    }
    return null;
  } catch (err) {
    return accessCheckFailed(err);
  }
}

/** Profile check for requests that only name an entry id. */
export async function findEntryEnv(
  id: string
): Promise<{ envKey: EnvKey | null; error: { message: string; code?: string } | null }> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_entries')
    .select('env_key')
    .eq('id', id)
    .maybeSingle();
  if (error) return { envKey: null, error };
  return { envKey: data ? parseEnvKey(data.env_key) : null, error: null };
}

/**
 * Counts an unlock attempt before it is checked. The write only succeeds if the
 * stored value is unchanged, so parallel guesses cannot share one slot.
 */
export async function claimAttempt(
  scope: string,
  maxAttempts = MAX_ATTEMPTS,
  windowMs = ATTEMPT_WINDOW_MS
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const key = `auth:attempts:${scope}`;
  const updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from('homekart_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw new Error(error.message);

  if (!data) {
    const { error: insertError } = await supabase
      .from('homekart_settings')
      .insert({ key, value: `1:${Date.now()}`, updated_at });
    return !insertError;
  }

  const [count, startedAt] = String(data.value).split(':').map(Number);
  const expired = !(Date.now() - startedAt < windowMs);
  if (!expired && count >= maxAttempts) return false;

  const { data: updated, error: updateError } = await supabase
    .from('homekart_settings')
    .update({ value: expired ? `1:${Date.now()}` : `${count + 1}:${startedAt}`, updated_at })
    .eq('key', key)
    .eq('value', data.value)
    .select('key');
  if (updateError) throw new Error(updateError.message);
  return (updated ?? []).length > 0;
}

export async function clearAttempts(scope: string): Promise<void> {
  await getSupabaseAdmin().from('homekart_settings').delete().eq('key', `auth:attempts:${scope}`);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAILY_ATTEMPTS = 15;

/**
 * Counts a guess at someone's PIN. Four digits need a daily limit too, or trying
 * a few every 15 minutes would find one within weeks. Returns an error, or null.
 */
export async function claimPinAttempt(personId: string): Promise<string | null> {
  if (!(await claimAttempt(`person-${personId}`))) {
    return 'Too many attempts. Try again in 15 minutes.';
  }
  if (!(await claimAttempt(`person-${personId}-day`, MAX_DAILY_ATTEMPTS, DAY_MS))) {
    return 'Too many attempts today. Try again tomorrow, or ask the admin for a new PIN.';
  }
  return null;
}

export async function clearPinAttempts(personId: string): Promise<void> {
  await Promise.all([clearAttempts(`person-${personId}`), clearAttempts(`person-${personId}-day`)]);
}
