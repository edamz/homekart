import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { NextRequest, NextResponse } from 'next/server';
import {
  clearChallenge,
  clearPinAttempts,
  getPeople,
  getPerson,
  grantChallenge,
  grantPersonCookie,
  readChallenge,
  requireApp,
} from '@/lib/access';
import { updatePerson } from '@/lib/people';

export const dynamic = 'force-dynamic';

const MAX_PASSKEYS = 10;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const EXPIRED = 'That took too long. Try again.';
const NOT_KNOWN = "This phone's fingerprint or Face ID isn't set up here. Sign in with your PIN.";

/** A passkey only works on the site it was made for. */
function siteOf(req: NextRequest): { rpID: string; expectedOrigin: string } {
  const host = req.headers.get('host') ?? '';
  const rpID = host.replace(/:\d+$/, '');
  return { rpID, expectedOrigin: `${rpID === 'localhost' ? 'http' : 'https'}://${host}` };
}

async function signInOptions(req: NextRequest): Promise<NextResponse> {
  // No list of passkeys: the phone knows which it has, and names stay private.
  const options = await generateAuthenticationOptions({
    rpID: siteOf(req).rpID,
    userVerification: 'required',
  });
  const res = NextResponse.json(options);
  grantChallenge(res, 'signin', options.challenge);
  return res;
}

async function signIn(req: NextRequest, response: any): Promise<NextResponse> {
  const expectedChallenge = readChallenge(req, 'signin');
  if (!expectedChallenge) return fail(EXPIRED);
  const person = (await getPeople(req)).find(
    (other) => other.active && other.passkeys?.some((passkey) => passkey.id === response?.id)
  );
  const passkey = person?.passkeys?.find((other) => other.id === response.id);
  if (!person || !passkey) return fail(NOT_KNOWN);

  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    ...toExpected(req),
    credential: {
      id: passkey.id,
      publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
      counter: passkey.counter,
    },
  }).catch(() => null);
  if (!result?.verified) return fail(NOT_KNOWN);

  const { newCounter } = result.authenticationInfo;
  // Most phones always send 0.
  if (newCounter !== passkey.counter) {
    await updatePerson(person.id, (latest) => ({
      ...latest,
      passkeys: latest.passkeys?.map((other) =>
        other.id === passkey.id ? { ...other, counter: newCounter } : other
      ),
    }));
  }
  await clearPinAttempts(person.id);
  const res = NextResponse.json({ ok: true });
  clearChallenge(res);
  grantPersonCookie(res, person);
  return res;
}

function toExpected(req: NextRequest) {
  const { rpID, expectedOrigin } = siteOf(req);
  return { expectedRPID: rpID, expectedOrigin, requireUserVerification: true };
}

/** Signing in with a phone's fingerprint or Face ID, and setting that up. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  try {
    if (body?.action === 'signin_options') return await signInOptions(req);
    if (body?.action === 'signin') return await signIn(req, body.response);

    const denied = await requireApp(req);
    if (denied) return denied;
    const me = await getPerson(req);
    if (!me) return fail('Sign in first.', 401);
    const use = `add-${me.id}`;

    if (body?.action === 'add_options') {
      const options = await generateRegistrationOptions({
        rpName: 'HomeKart',
        rpID: siteOf(req).rpID,
        userID: new TextEncoder().encode(me.id),
        userName: me.name,
        attestationType: 'none',
        excludeCredentials: (me.passkeys ?? []).map(({ id }) => ({ id })),
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          residentKey: 'required',
          userVerification: 'required',
        },
      });
      const res = NextResponse.json(options);
      grantChallenge(res, use, options.challenge);
      return res;
    }

    if (body?.action === 'add') {
      const expectedChallenge = readChallenge(req, use);
      if (!expectedChallenge) return fail(EXPIRED);
      const result = await verifyRegistrationResponse({
        response: body.response,
        expectedChallenge,
        ...toExpected(req),
      }).catch(() => null);
      if (!result?.verified) return fail('Could not set that up. Try again.');
      const { id, publicKey, counter } = result.registrationInfo.credential;
      const passkey = { id, publicKey: Buffer.from(publicKey).toString('base64url'), counter };
      await updatePerson(me.id, (latest) => ({
        ...latest,
        passkeys: [...(latest.passkeys ?? []).filter((other) => other.id !== id), passkey].slice(
          -MAX_PASSKEYS
        ),
      }));
      const res = NextResponse.json({ ok: true });
      clearChallenge(res);
      return res;
    }

    if (body?.action === 'remove') {
      await updatePerson(me.id, (latest) => ({ ...latest, passkeys: [] }));
      return NextResponse.json({ ok: true });
    }
    return fail('Nothing to change.');
  } catch (err) {
    console.error('Passkey request failed', err);
    return fail('Could not check access.', 500);
  }
}
