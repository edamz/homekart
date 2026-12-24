import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { hasValidApiKey, isAuthorizedWrite, parseEnvKey } from '@/lib/shortcut-auth';

export type EnvKey = 'mine' | 'spouse';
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

/** Household-level check. Returns an error response, or null when allowed. */
export function denyApp(req: NextRequest, write = false): NextResponse | null {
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

/** Profile-level check: Adam's list needs the PIN unless it is shared. */
export async function denyEnv(req: NextRequest, envKey: EnvKey): Promise<NextResponse | null> {
  if (envKey !== 'mine') return null;
  try {
    if (!(await isMineLocked(req))) return null;
  } catch {
    return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
  }
  return NextResponse.json({ error: 'PIN required.', code: 'mine_locked' }, { status: 403 });
}

/** Profile check for requests that only name an entry id. */
export async function findEntryEnv(
  id: string
): Promise<{ envKey: EnvKey | null; error: string | null }> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_entries')
    .select('env_key')
    .eq('id', id)
    .maybeSingle();
  if (error) return { envKey: null, error: error.message };
  return { envKey: data ? parseEnvKey(data.env_key) : null, error: null };
}

/**
 * Counts an unlock attempt before it is checked. The write only succeeds if the
 * stored value is unchanged, so parallel guesses cannot share one slot.
 */
export async function claimAttempt(scope: Scope): Promise<boolean> {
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
  const expired = !(Date.now() - startedAt < ATTEMPT_WINDOW_MS);
  if (!expired && count >= MAX_ATTEMPTS) return false;

  const { data: updated, error: updateError } = await supabase
    .from('homekart_settings')
    .update({ value: expired ? `1:${Date.now()}` : `${count + 1}:${startedAt}`, updated_at })
    .eq('key', key)
    .eq('value', data.value)
    .select('key');
  if (updateError) throw new Error(updateError.message);
  return (updated ?? []).length > 0;
}

export async function clearAttempts(scope: Scope): Promise<void> {
  await getSupabaseAdmin().from('homekart_settings').delete().eq('key', `auth:attempts:${scope}`);
}
