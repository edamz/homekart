'use client';

import React, { useState } from 'react';
import { Lock } from 'lucide-react';

/** Sends a sign-in or a new code. Resolves to an error message, or null when it worked. */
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
  const { error, busy, onSubmit } = useSubmit(async () => {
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
          Sign in
        </h2>
        <p className="mt-0.5 text-xs text-ui-500">This phone will stay signed in.</p>
      </div>
      <label className="block text-xs font-semibold text-ui-600">
        Your name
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
        Your code
        <input
          type="password"
          autoComplete="current-password"
          {...plainInput}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <ErrorText error={error} />
      <button type="submit" disabled={busy || !name.trim() || !code.trim()} className={buttonClass}>
        {busy ? 'Checking...' : 'Sign in'}
      </button>
    </form>
  );
}

/** Replaces a starter code, or with `askCurrent`, the person's own code. */
export function ChooseCodeForm({
  name,
  askCurrent = false,
  onDone,
  onCancel,
}: {
  name: string;
  askCurrent?: boolean;
  onDone: () => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [current, setCurrent] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const { error, busy, onSubmit } = useSubmit(async () => {
    if (code.trim() !== again.trim()) return "The two codes don't match.";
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
        <h2 className="text-base font-bold">{askCurrent ? 'Change your code' : `Hi ${name}`}</h2>
        <p className="mt-0.5 text-xs text-ui-500">
          {askCurrent
            ? 'Your other devices will need to sign in again.'
            : 'Choose your own code. At least 6 letters or digits.'}
        </p>
      </div>
      <input type="text" autoComplete="username" value={name} readOnly hidden />
      {askCurrent && (
        <label className="block text-xs font-semibold text-ui-600">
          Current code
          <input
            type="password"
            autoComplete="current-password"
            {...plainInput}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
      )}
      <label className="block text-xs font-semibold text-ui-600">
        New code
        <input
          type="password"
          autoComplete="new-password"
          {...plainInput}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <label className="block text-xs font-semibold text-ui-600">
        New code again
        <input
          type="password"
          autoComplete="new-password"
          {...plainInput}
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <ErrorText error={error} />
      <button type="submit" disabled={busy || !code.trim() || !again.trim()} className={buttonClass}>
        {busy ? 'Saving...' : 'Save code'}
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
