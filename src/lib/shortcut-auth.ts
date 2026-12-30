import { NextRequest, NextResponse } from 'next/server';
import { budgetRole, hashKey, listName, readPeople } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

/**
 * Whose list a Shortcut may add to. A personal key only reaches its owner's list,
 * and the household key only Adam's and Amee's.
 */
export async function resolveShortcut(
  secret: string | null,
  env: string | null | undefined
): Promise<{ envKey: EnvKey; name: string } | { denied: NextResponse }> {
  let people;
  try {
    people = await readPeople();
  } catch (err) {
    console.error('Access check failed', err);
    return { denied: NextResponse.json({ error: 'Could not check access.' }, { status: 500 }) };
  }

  const ownerId = /^hk_([a-z0-9]+)_[0-9a-f]+$/.exec(secret ?? '')?.[1];
  if (ownerId && secret) {
    const owner = people.find((person) => person.id === ownerId);
    if (
      !owner?.active ||
      owner.shortcutHash !== hashKey(secret) ||
      budgetRole(owner, owner.id, people) === 'viewer'
    ) {
      return { denied: unauthorized() };
    }
    return { envKey: owner.id, name: owner.name };
  }

  const denied =
    people.length > 0 && !process.env.SHORTCUT_API_SECRET ? unauthorized() : denyHouseholdKey(secret);
  if (denied) return { denied };
  const envKey = env === 'spouse' ? 'spouse' : 'mine';
  return { envKey, name: listName(envKey, people) };
}

function denyHouseholdKey(secret: string | null): NextResponse | null {
  const expected = process.env.SHORTCUT_API_SECRET;
  if (expected && secret !== expected) {
    return unauthorized();
  }
  if (!expected && process.env.HOMEKART_PASSCODE?.trim()) {
    return NextResponse.json(
      { error: 'Set SHORTCUT_API_SECRET to use Shortcuts when a passcode is on.' },
      { status: 401 }
    );
  }
  return null;
}

export function hasValidApiKey(req: NextRequest): boolean {
  const expected = process.env.HOMEKART_API_KEY;
  if (!expected) return false;

  const auth = req.headers.get('authorization') ?? '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const headerKey = req.headers.get('x-homekart-key')?.trim() ?? '';

  return bearer === expected || headerKey === expected;
}

function isSameHost(value: string | null, host: string | null): boolean {
  if (!value || !host) return false;
  try {
    return new URL(value).host === host;
  } catch {
    return false;
  }
}

/**
 * Write check used only when HOMEKART_PASSCODE is not set. The same-origin part
 * stops other websites, but not scripts, which can send any Origin they like.
 */
export function isAuthorizedWrite(req: NextRequest): boolean {
  if (!process.env.HOMEKART_API_KEY || hasValidApiKey(req)) return true;
  if (req.headers.get('authorization') || req.headers.get('x-homekart-key')) return false;

  const host = req.headers.get('host');
  return isSameHost(req.headers.get('origin'), host) || isSameHost(req.headers.get('referer'), host);
}

/** Which list a request names. Whether it may be opened is checked separately. */
export function parseEnvKey(raw: unknown): EnvKey {
  return typeof raw === 'string' && /^[a-z0-9]{1,32}$/.test(raw) ? raw : 'mine';
}
