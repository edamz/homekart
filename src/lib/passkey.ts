import {
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Whether this phone has a fingerprint, Face ID or screen lock the app can use. */
export const canUsePasskey = () => platformAuthenticatorIsAvailable().catch(() => false);

async function post(apiFetch: Fetch, body: Record<string, unknown>) {
  const res = await apiFetch('/api/passkey', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || 'Could not connect. Try again.');
  return json;
}

function explain(err: unknown, cancelled: string): string {
  if (!(err instanceof Error)) return cancelled;
  // The phone gives the same error for cancelling, waiting too long and having none saved.
  if (err.name === 'NotAllowedError' || err.name === 'AbortError') return cancelled;
  if (err.name === 'InvalidStateError') return 'This phone is already set up.';
  if (err.name === 'TypeError') return 'Could not connect. Try again.';
  return err.name === 'Error' ? err.message : cancelled;
}

/** Both resolve to an error message, or null when it worked. */
export async function signInWithPasskey(): Promise<string | null> {
  try {
    const optionsJSON = await post(fetch, { action: 'signin_options' });
    const response = await startAuthentication({ optionsJSON });
    await post(fetch, { action: 'signin', response });
    return null;
  } catch (err) {
    return explain(err, "That didn't work. Sign in with your PIN, then set it up in App Settings.");
  }
}

export async function addPasskey(apiFetch: Fetch): Promise<string | null> {
  try {
    const optionsJSON = await post(apiFetch, { action: 'add_options' });
    const response = await startRegistration({ optionsJSON });
    await post(apiFetch, { action: 'add', response });
    return null;
  } catch (err) {
    return explain(err, 'It was not set up. Try again.');
  }
}

export async function removePasskeys(apiFetch: Fetch): Promise<string | null> {
  try {
    await post(apiFetch, { action: 'remove' });
    return null;
  } catch (err) {
    return explain(err, 'Could not turn it off. Try again.');
  }
}
