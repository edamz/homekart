'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, Home, Plane, Receipt, ScanFace, ShoppingBasket } from 'lucide-react';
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

const cardClass = 'bg-ui-0 w-full max-w-xs rounded-2xl p-4 shadow-xl space-y-3 text-ui-900';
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

/** Who last used the app on this device, so they only need their PIN. */
const LAST_PERSON_KEY = 'homekart_last_person';

export function rememberPerson(name: string | null) {
  try {
    if (name) localStorage.setItem(LAST_PERSON_KEY, name);
    else localStorage.removeItem(LAST_PERSON_KEY);
  } catch {
    // Ignore storage errors
  }
}

function lastPerson(): string | null {
  try {
    return localStorage.getItem(LAST_PERSON_KEY);
  } catch {
    return null;
  }
}

/** What this device calls its own lock. */
function deviceLock(): { label: string; Icon: typeof Fingerprint } {
  const agent = navigator.userAgent;
  if (/iPhone/.test(agent)) {
    // The ones with a Home button are the shorter ones.
    return screen.height / screen.width > 2
      ? { label: 'Use Face ID', Icon: ScanFace }
      : { label: 'Use Touch ID', Icon: Fingerprint };
  }
  if (/iPad|Macintosh/.test(agent)) {
    return navigator.maxTouchPoints > 1
      ? { label: 'Use Face ID or Touch ID', Icon: ScanFace }
      : { label: 'Use Touch ID', Icon: Fingerprint };
  }
  if (/Windows/.test(agent)) return { label: 'Use Windows Hello', Icon: ScanFace };
  return { label: 'Use Fingerprint or Screen Lock', Icon: Fingerprint };
}

const corners = [
  { Icon: Home, place: '-left-9 -top-6 h-32 w-32 -rotate-[10deg] pc:h-52 pc:w-52' },
  { Icon: ShoppingBasket, place: '-right-6 -top-2 h-24 w-24 rotate-12 pc:h-44 pc:w-44' },
  { Icon: Receipt, place: '-left-8 bottom-7 h-[7.5rem] w-[7.5rem] -rotate-12 pc:h-48 pc:w-48' },
  { Icon: Plane, place: '-right-5 bottom-6 h-28 w-28 rotate-[8deg] pc:h-48 pc:w-48' },
];

/** The page behind everything asked before the app opens. */
function SignInPage({
  title,
  hint,
  error = null,
  footer,
  children,
}: {
  /** The app's own name when there is none. */
  title?: string;
  hint: string;
  /** Takes the place of the hint. */
  error?: string | null;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="signin-page relative flex min-h-[100dvh] flex-col items-center overflow-hidden px-5 pb-4 pt-[clamp(1.25rem,6dvh,4rem)] text-slate-900 dark:text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 text-emerald-600/20 dark:text-emerald-400/25"
      >
        {corners.map(({ Icon, place }, i) => (
          <Icon
            key={place}
            strokeWidth={1.1}
            className={`absolute ${place} ${i > 1 ? '[@media(max-height:640px)]:hidden' : ''}`}
          />
        ))}
      </div>
      <div className="relative flex w-full max-w-xs flex-1 flex-col">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon.svg"
            alt=""
            className={`mx-auto mb-2.5 ${title ? 'h-[3.375rem] w-[3.375rem]' : 'h-[4.375rem] w-[4.375rem]'}`}
          />
          <h1
            className={
              title
                ? 'break-words text-xl font-extrabold'
                : 'text-xl font-extrabold tracking-widest text-emerald-700 dark:text-white'
            }
          >
            {title ?? 'HOMEKART'}
          </h1>
          <div className="mt-1 flex min-h-[2.25rem] items-start justify-center text-[13px] leading-[1.125rem]">
            {error ? (
              <p
                role="alert"
                className="text-balance font-semibold text-rose-700 dark:text-rose-200"
              >
                {error}
              </p>
            ) : (
              <p className="text-slate-600 dark:text-slate-200">{hint}</p>
            )}
          </div>
        </div>
        {children}
        {footer && (
          <div className="mt-auto flex flex-wrap items-center justify-center gap-x-4 pt-3 text-[13px]">
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}

const linkClass = 'py-2 font-bold text-emerald-700 dark:text-emerald-300';
const plainLinkClass = 'py-2 text-slate-600 dark:text-slate-300';

/** One field shown as a box for each digit. */
function PinBoxes({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  return (
    <label className="block text-xs font-semibold text-ui-600">
      {label}
      <span className="group relative mt-1 flex gap-2">
        <input
          {...pinInput}
          {...plainInput}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(digitsOnly(e.target.value))}
          // Digits are only added and removed at the end.
          onSelect={(e) => {
            const field = e.currentTarget;
            const end = field.value.length;
            const { selectionStart: from, selectionEnd: to } = field;
            // All of it can still be selected, to replace it.
            if (from === to && to !== end) field.setSelectionRange(end, end);
          }}
          className="absolute inset-0 h-full w-full cursor-text opacity-0"
        />
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            aria-hidden
            className={`flex h-[3.25rem] flex-1 items-center justify-center rounded-xl border-[1.5px] border-ui-300 ${
              i === Math.min(value.length, 3)
                ? 'group-focus-within:border-emerald-600 group-focus-within:ring-2 group-focus-within:ring-emerald-600/25'
                : ''
            }`}
          >
            {i < value.length && <span className="h-2.5 w-2.5 rounded-full bg-ui-900" />}
          </span>
        ))}
      </span>
    </label>
  );
}

const keyClass =
  'flex h-[clamp(2.75rem,9.5dvh,4.125rem)] w-[clamp(2.75rem,9.5dvh,4.125rem)] touch-manipulation select-none items-center justify-center rounded-full transition active:scale-95 disabled:opacity-50';

/** Numbers to tap, for someone this device knows. */
function NumberPad({
  code,
  busy,
  onChange,
  lock,
}: {
  code: string;
  busy: boolean;
  onChange: (code: string) => void;
  /** Takes the free corner. */
  lock?: React.ReactNode;
}) {
  const press = (key: string) => {
    if (busy) return;
    if (key === 'Backspace') onChange(code.slice(0, -1));
    else if (code.length < 4) onChange(code + key);
  };
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key) || e.key === 'Backspace') pressRef.current(e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <div
        role="status"
        aria-label={`${code.length} of 4 digits entered`}
        className={`mt-2.5 flex justify-center gap-4 ${busy ? 'animate-pulse' : ''}`}
      >
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-3.5 w-3.5 rounded-full border-2 border-emerald-700 dark:border-emerald-300 ${
              i < code.length ? 'bg-emerald-700 dark:bg-emerald-300' : ''
            }`}
          />
        ))}
      </div>
      <div
        role="group"
        aria-label="Your PIN"
        className="mx-auto mt-[clamp(1rem,4dvh,2.25rem)] grid grid-cols-3 justify-items-center gap-x-6 gap-y-3"
      >
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'lock', '0', 'Backspace'].map((key) =>
          key === 'lock' ? (
            <div key={key}>{lock}</div>
          ) : key === 'Backspace' ? (
            <button
              key={key}
              type="button"
              aria-label="Delete Last Digit"
              disabled={busy || code === ''}
              onClick={() => press(key)}
              className={`${keyClass} text-emerald-700 dark:text-emerald-300`}
            >
              <Delete className="h-7 w-7" />
            </button>
          ) : (
            <button
              key={key}
              type="button"
              disabled={busy}
              onClick={() => press(key)}
              className={`${keyClass} bg-white text-[1.625rem] font-medium text-slate-900 shadow-md shadow-emerald-950/10 active:bg-emerald-100 dark:bg-white/15 dark:text-white dark:shadow-none dark:active:bg-white/30`}
            >
              {key}
            </button>
          )
        )}
      </div>
    </>
  );
}

/** The name once on each phone, then the number pad every time. */
export function SignInForm({ onDone }: { onDone: () => Promise<void> }) {
  const [known, setKnown] = useState(lastPerson);
  const [name, setName] = useState(known ?? '');
  const [step, setStep] = useState<'name' | 'pin' | 'forgot'>(known ? 'pin' : 'name');
  const [code, setCode] = useState('');
  const [hasPasskey, setHasPasskey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lock] = useState(deviceLock);
  const person = name.trim();

  useEffect(() => {
    canUsePasskey().then(setHasPasskey);
  }, []);

  const attempt = async (action: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const message = await action();
    if (message) {
      setError(message);
      setCode('');
    } else await onDone();
    setBusy(false);
  };
  const signIn = (pin: string) => attempt(() => postAuth({ name: person, code: pin }));
  const signInWithPhone = () => attempt(signInWithPasskey);
  const show = (next: typeof step) => {
    setStep(next);
    setCode('');
    setError(null);
  };

  if (step === 'pin') {
    return (
      <SignInPage
        title={person === known ? `Welcome back, ${person}` : `Hi ${person}`}
        hint="Enter your PIN"
        error={error}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                // One just typed may only need a letter changed.
                if (person === known) setName('');
                rememberPerson(null);
                setKnown(null);
                show('name');
              }}
              className={`max-w-full break-words ${linkClass}`}
            >
              Not {person}?
            </button>
            <button type="button" onClick={() => show('forgot')} className={plainLinkClass}>
              Forgot your PIN?
            </button>
          </>
        }
      >
        <NumberPad
          code={code}
          busy={busy}
          onChange={(pin) => {
            setCode(pin);
            if (pin.length === 4) signIn(pin);
          }}
          lock={
            hasPasskey && (
              <button
                type="button"
                aria-label={lock.label}
                title={lock.label}
                disabled={busy}
                onClick={signInWithPhone}
                className={`${keyClass} text-emerald-700 dark:text-emerald-300`}
              >
                <lock.Icon className="h-8 w-8" />
              </button>
            )
          }
        />
      </SignInPage>
    );
  }

  const forgot = step === 'forgot';
  return (
    <SignInPage
      title={forgot ? 'Forgot Your PIN?' : undefined}
      hint={forgot ? 'Ask the admin for a new one.' : 'Your home budget, together'}
      footer={
        forgot && (
          <button type="button" onClick={() => show(person ? 'pin' : 'name')} className={linkClass}>
            Back to PIN
          </button>
        )
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!person || busy) return;
          if (!forgot) show('pin');
          else if (code.trim()) signIn(code);
        }}
        className={`${cardClass} mx-auto`}
      >
        {forgot && (
          <p className="text-xs text-ui-600">
            If you have a longer code, or the admin&apos;s recovery code, sign in with it here.
          </p>
        )}
        <label className="block text-xs font-semibold text-ui-600">
          Your Name
          <input
            type="text"
            autoComplete="username"
            {...plainInput}
            autoCapitalize="words"
            enterKeyHint={forgot ? undefined : 'next'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
        {forgot && (
          <label className="block text-xs font-semibold text-ui-600">
            Longer Code
            <input
              type="password"
              autoComplete="off"
              {...plainInput}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={`mt-1 ${fieldClass}`}
            />
          </label>
        )}
        <ErrorText error={error} />
        <button
          type="submit"
          disabled={busy || !person || (forgot && !code.trim())}
          className={buttonClass}
        >
          {!forgot ? 'Continue' : busy ? 'Checking...' : 'Sign In'}
        </button>
        {!forgot && hasPasskey && (
          <>
            <div className="flex items-center gap-2.5 text-xs text-ui-500">
              <span className="h-px flex-1 bg-ui-200" />
              or
              <span className="h-px flex-1 bg-ui-200" />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={signInWithPhone}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600/40 py-2.5 text-sm font-semibold text-emerald-700 disabled:opacity-50"
            >
              <lock.Icon className="h-[1.125rem] w-[1.125rem]" />
              {lock.label}
            </button>
          </>
        )}
      </form>
    </SignInPage>
  );
}

/** Replaces a starter PIN: the new one, then the same again. */
export function ChoosePinPage({ name, onDone }: { name: string; onDone: () => Promise<void> }) {
  const [first, setFirst] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startAgain = (message: string | null) => {
    setFirst(null);
    setCode('');
    setError(message);
  };
  const change = async (pin: string) => {
    setCode(pin);
    if (pin.length < 4) return;
    if (first === null) {
      setFirst(pin);
      setCode('');
      setError(null);
    } else if (pin !== first) {
      startAgain("The two PINs don't match. Choose again.");
    } else {
      setBusy(true);
      const message = await postAuth({ new_code: pin });
      if (message) startAgain(message);
      else await onDone();
      setBusy(false);
    }
  };
  return (
    <SignInPage
      title={first === null ? `Hi ${name}` : 'Once More'}
      hint={first === null ? 'Choose your own 4-digit PIN' : 'Enter the same PIN again'}
      error={error}
      footer={
        first !== null && (
          <button
            type="button"
            disabled={busy}
            onClick={() => startAgain(null)}
            className={linkClass}
          >
            Start Again
          </button>
        )
      }
    >
      <NumberPad code={code} busy={busy} onChange={change} />
    </SignInPage>
  );
}

/** Changes the person's own PIN. */
export function ChooseCodeForm({
  name,
  hasPin = true,
  onDone,
  onCancel,
}: {
  name: string;
  /** False when the current one is a longer code. */
  hasPin?: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [current, setCurrent] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const { error, busy, onSubmit } = useSubmit(async () => {
    if (code.trim() !== again.trim()) return "The two PINs don't match.";
    const message = await postAuth({
      new_code: code,
      current_code: current,
    });
    if (!message) onDone();
    return message;
  });
  return (
    <form onSubmit={onSubmit} className={cardClass}>
      <div>
        <h2 className="text-base font-bold">Change Your PIN</h2>
        <p className="mt-0.5 text-xs text-ui-500">Your other devices will need to sign in again.</p>
      </div>
      <input type="text" autoComplete="username" value={name} readOnly hidden />
      {hasPin && (
        <PinBoxes
          label="Current PIN"
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
      )}
      {!hasPin && (
        <label className="block text-xs font-semibold text-ui-600">
          Current Code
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
      <PinBoxes label="New PIN" value={code} onChange={setCode} autoComplete="new-password" />
      <PinBoxes
        label="New PIN Again"
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
      />
      <ErrorText error={error} />
      <button
        type="submit"
        disabled={busy || !code.trim() || !again.trim()}
        className={buttonClass}
      >
        {busy ? 'Saving...' : 'Save PIN'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="w-full py-2 rounded-xl border border-ui-300 text-sm font-semibold text-ui-700"
      >
        Cancel
      </button>
    </form>
  );
}
