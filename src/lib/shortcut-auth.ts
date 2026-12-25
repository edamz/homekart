import { NextRequest, NextResponse } from 'next/server';

/** Key check for the addresses that iPhone Shortcuts call. */
export function denyShortcut(secret: string | null): NextResponse | null {
  const expected = process.env.SHORTCUT_API_SECRET;
  if (expected && secret !== expected) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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

export function parseEnvKey(raw: string | null | undefined): 'mine' | 'spouse' {
  return raw === 'spouse' ? 'spouse' : 'mine';
}
