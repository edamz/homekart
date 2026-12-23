import { NextRequest } from 'next/server';

export function isValidShortcutRequest(req: NextRequest): boolean {
  const expected = process.env.HOMEKART_API_KEY;
  if (!expected) return true;

  const auth = req.headers.get('authorization') ?? '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const headerKey = req.headers.get('x-homekart-key')?.trim() ?? '';

  return bearer === expected || headerKey === expected;
}

export function isAuthorizedWrite(req: NextRequest): boolean {
  const expected = process.env.HOMEKART_API_KEY;
  if (!expected) return true;

  if (isValidShortcutRequest(req)) {
    return true;
  }

  // Same-origin browser requests (no Authorization/x-homekart-key header)
  const auth = req.headers.get('authorization');
  const headerKey = req.headers.get('x-homekart-key');
  if (!auth && !headerKey) {
    const origin = req.headers.get('origin');
    const host = req.headers.get('host');
    if (origin && host && origin.includes(host)) {
      return true;
    }
    const referer = req.headers.get('referer');
    if (referer && host && referer.includes(host)) {
      return true;
    }
  }

  return false;
}

export function parseEnvKey(raw: string | null | undefined): 'mine' | 'spouse' {
  return raw === 'spouse' ? 'spouse' : 'mine';
}
