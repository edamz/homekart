'use client';

import React, { useEffect, useState } from 'react';
import { Fingerprint, Lock } from 'lucide-react';
import { canUsePasskey, signInWithPasskey } from '@/lib/passkey';

/** Sends a sign-in or a new PIN. Resolves to an error message, or null when it worked. */
export async function postAuth(body: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.error || 'Could not sign in.';
  } catch {
    return 'Could not connect. Try again.';
  }
}

export const fieldClass =
  'w-full border border-ui-300 rounded-xl p-2.5 text-base text-ui-900 focus:outline-none focus:border-emerald-600';

/** For a 4-digit PIN: the number keypad, and nothing but digits. */
export const pinInput = { type: 'password', inputMode: 'numeric', maxLength: 4 } as const;
export const digitsOnly = (value: string) => value.replace(/\D/g, '');

const plainInput = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const;

function useSubmit(action: () => Promise<string | null>) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(await action());
    setBusy(false);
  };
  return { error, busy, onSubmit };
}

const cardClass = 'bg-ui-0 w-full max-w-xs rounded-2xl p-4 shadow-2xl space-y-3 text-ui-900';
const buttonClass =
  'w-full py-2.5 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-sm font-semibold shadow';

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {error}
    </p>
  );
}

/** Asked once on each phone. */
export function SignInForm({ onDone }: { onDone: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [forgot, setForgot] = useState(false);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  useEffect(() => {
    canUsePasskey().then(setHasPasskey);
  }, []);

  const signInWithPhone = async () => {
    setPasskeyBusy(true);
    setPasskeyError(null);
    const message = await signInWithPasskey();
    if (message) setPasskeyError(message);
    else await onDone();
    setPasskeyBusy(false);
  };

  const { error, busy, onSubmit } = useSubmit(async () => {
    setPasskeyError(null);
    const message = await postAuth({ name, code });
    if (message) setCode('');
    else await onDone();
    return message;
  });
  return (
    <form onSubmit={onSubmit} className={cardClass}>
      <div>
        <h2 className="text-base font-bold flex items-center gap-1.5">
          <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
          Sign In
        </h2>
        <p className="mt-0.5 text-xs text-ui-500">This phone will stay signed in.</p>
      </div>
      <label className="block text-xs font-semibold text-ui-600">
        Your Name
        <input
          type="text"
          autoComplete="username"
          {...plainInput}
          autoCapitalize="words"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <label className="block text-xs font-semibold text-ui-600">
        {forgot ? 'Longer Code' : 'Your PIN'}
        <input
          {...(forgot ? { type: 'password' } : pinInput)}
          key={forgot ? 'recovery' : 'pin'}
          autoComplete={forgot ? 'off' : 'current-password'}
          {...plainInput}
          value={code}
          onChange={(e) => setCode(forgot ? e.target.value : digitsOnly(e.target.value))}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      {forgot && (
        <p className="text-[11px] text-ui-500">
          For a code from before 4-digit PINs, or the admin&apos;s recovery code. If you forgot your
          PIN, ask the admin for a new one.
        </p>
      )}
      <ErrorText error={passkeyError ?? error} />
      <button type="submit" disabled={busy || !name.trim() || !code.trim()} className={buttonClass}>
        {busy ? 'Checking...' : 'Sign In'}
      </button>
      {hasPasskey && (
        <button
          type="button"
          disabled={busy || passkeyBusy}
          onClick={signInWithPhone}
          className="w-full py-2.5 rounded-xl border border-ui-300 disabled:opacity-50 text-ui-700 text-sm font-semibold flex items-center justify-center gap-1.5"
        >
          <Fingerprint className="w-4 h-4" />
          Use Fingerprint or Face ID
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setForgot(!forgot);
          setCode('');
        }}
        className="w-full text-xs font-semibold text-ui-500 underline underline-offset-2"
      >
        {forgot ? 'Back to PIN' : 'Forgot PIN or have a longer code?'}
      </button>
    </form>
  );
}

/** Replaces a starter PIN, or with `askCurrent`, the person's own PIN. */
export function ChooseCodeForm({
  name,
  askCurrent = false,
  hasPin = true,
  onDone,
  onCancel,
}: {
  name: string;
  askCurrent?: boolean;
  /** False when the current one is a longer code. */
  hasPin?: boolean;
  onDone: () => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [current, setCurrent] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const { error, busy, onSubmit } = useSubmit(async () => {
    if (code.trim() !== again.trim()) return "The two PINs don't match.";
    const message = await postAuth({
      new_code: code,
      ...(askCurrent ? { current_code: current } : {}),
    });
    if (!message) await onDone();
    return message;
  });
  return (
    <form onSubmit={onSubmit} className={cardClass}>
      <div>
        <h2 className="text-base font-bold">{askCurrent ? 'Change Your PIN' : `Hi ${name}`}</h2>
        <p className="mt-0.5 text-xs text-ui-500">
          {askCurrent
            ? 'Your other devices will need to sign in again.'
            : 'Choose your own 4-digit PIN.'}
        </p>
      </div>
      <input type="text" autoComplete="username" value={name} readOnly hidden />
      {askCurrent && (
        <label className="block text-xs font-semibold text-ui-600">
          {hasPin ? 'Current PIN' : 'Current Code'}
          <input
            {...(hasPin ? pinInput : { type: 'password' })}
            autoComplete="current-password"
            {...plainInput}
            value={current}
            onChange={(e) => setCurrent(hasPin ? digitsOnly(e.target.value) : e.target.value)}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
      )}
      <label className="block text-xs font-semibold text-ui-600">
        New PIN
        <input
          {...pinInput}
          autoComplete="new-password"
          {...plainInput}
          value={code}
          onChange={(e) => setCode(digitsOnly(e.target.value))}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <label className="block text-xs font-semibold text-ui-600">
        New PIN Again
        <input
          {...pinInput}
          autoComplete="new-password"
          {...plainInput}
          value={again}
          onChange={(e) => setAgain(digitsOnly(e.target.value))}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <ErrorText error={error} />
      <button type="submit" disabled={busy || !code.trim() || !again.trim()} className={buttonClass}>
        {busy ? 'Saving...' : 'Save PIN'}
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="w-full py-2 rounded-xl border border-ui-300 text-sm font-semibold text-ui-700"
        >
          Cancel
        </button>
      )}
    </form>
  );
}
