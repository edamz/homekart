'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, UserPlus, X } from 'lucide-react';
import { Toggle } from '@/components/SettingsParts';
import { digitsOnly, fieldClass, pinInput } from '@/components/SignIn';
import { DOTS } from '@/lib/themes';
import { COLORS, type PersonColor } from '@/lib/people-types';

type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

interface PersonRow {
  id: string;
  name: string;
  color: PersonColor;
  admin: boolean;
  active: boolean;
  beta_budgets: boolean;
  waiting: boolean;
}

interface StarterCode {
  name: string;
  code: string;
}

export async function postPeople(
  apiFetch: ApiFetch,
  body: Record<string, unknown>
): Promise<{ error?: string; codes?: StarterCode[]; key?: string; id?: string }> {
  try {
    const res = await apiFetch('/api/people', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    return res.ok ? json : { error: json?.error || 'Could not save. Try again.' };
  } catch {
    return { error: 'Could not connect. Try again.' };
  }
}

const smallButton =
  'py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const mainButton =
  'w-full py-2.5 rounded-xl bg-accent disabled:opacity-50 text-accent-ink text-sm font-semibold';

function Switch({
  on,
  label,
  about,
  onChange,
}: {
  on: boolean;
  label: string;
  about: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <span className="block text-xs font-semibold text-ui-700">{label}</span>
        <span className="block text-[11px] leading-snug text-ui-500">{about}</span>
      </div>
      <Toggle label={label} on={on} onToggle={() => onChange(!on)} />
    </div>
  );
}

const COLOR_NAMES: Record<PersonColor, string> = {
  emerald: 'Green',
  violet: 'Violet',
  pink: 'Pink',
  cyan: 'Cyan',
  orange: 'Orange',
  blue: 'Blue',
};

/** What someone is called, and the colour of their tag. */
function Details({
  person,
  people,
  busy,
  onSave,
}: {
  person: PersonRow;
  people: PersonRow[];
  busy: boolean;
  /** Resolves to what went wrong, or null when it was saved. */
  onSave: (name: string, color: PersonColor) => Promise<string | null>;
}) {
  const [name, setName] = useState(person.name);
  const [color, setColor] = useState(person.color);
  const [error, setError] = useState<string | null>(null);
  const changed = name.trim() !== person.name || color !== person.color;
  const sharing = people.filter((other) => other.id !== person.id && other.color === color);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(await onSave(name, color));
      }}
    >
      <label className="block text-xs font-semibold text-ui-700">
        Name
        <input
          type="text"
          autoComplete="off"
          maxLength={20}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      <p className="!mt-1 text-[11px] leading-snug text-ui-500">
        Also used to sign in. An old name still works for that.
      </p>
      <fieldset>
        <legend className="text-xs font-semibold text-ui-700">Tag Color</legend>
        <div className="mt-1.5 flex gap-3">
          {COLORS.map((option) => (
            <button
              key={option}
              type="button"
              aria-label={COLOR_NAMES[option]}
              aria-pressed={color === option}
              onClick={() => setColor(option)}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-white ${DOTS[option]} ${
                color === option ? 'ring-2 ring-ui-500 ring-offset-2 ring-offset-ui-0' : ''
              }`}
            >
              {color === option && <Check className="h-4 w-4" strokeWidth={3} />}
            </button>
          ))}
        </div>
        {sharing.length > 0 && (
          <p className="mt-2 text-[11px] text-ui-500">
            {sharing.map((other) => other.name).join(' and ')} also{' '}
            {sharing.length === 1 ? 'has' : 'have'} this color.
          </p>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
      {changed && (
        <button type="submit" disabled={busy || !name.trim()} className={mainButton}>
          Save
        </button>
      )}
    </form>
  );
}

function StarterCodes({ codes, onDone }: { codes: StarterCode[]; onDone: () => void }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-ui-600">
        Give each person their starter PIN. They sign in with their name and this PIN, then
        choose their own. <strong className="text-ui-900">You won&apos;t see these again</strong>,
        but you can make a new one any time.
      </p>
      <ul className="rounded-xl border border-ui-200 divide-y divide-ui-100">
        {codes.map(({ name, code }) => (
          <li key={name} className="flex items-center justify-between px-3 py-2.5">
            <span className="text-sm font-semibold text-ui-800">{name}</span>
            <code className="select-all font-mono text-base tracking-wider text-ui-900">{code}</code>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onDone} className={mainButton}>
        I&apos;ve Saved Them
      </button>
    </div>
  );
}

function SetUp({
  askPin,
  apiFetch,
  onCodes,
}: {
  askPin: boolean;
  apiFetch: ApiFetch;
  onCodes: (codes: StarterCode[]) => void;
}) {
  const [pin, setPin] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (code.trim() !== again.trim()) {
      setError("The two PINs don't match.");
      return;
    }
    setBusy(true);
    const result = await postPeople(apiFetch, { action: 'turn_on', pin, code });
    setBusy(false);
    if (result.error) setError(result.error);
    else onCodes(result.codes ?? []);
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <ul className="text-xs text-ui-600 space-y-1.5 list-disc pl-4">
        <li>Adam, Amee and Kudey each sign in with their own 4-digit PIN, once per phone. You can add more people after.</li>
        <li>Everyone&apos;s spending is private unless they share it.</li>
        <li>This replaces the household passcode and Adam&apos;s PIN.</li>
        <li>Every phone will ask to sign in, so do this when Amee can be reached.</li>
      </ul>
      {askPin && (
        <label className="block text-xs font-semibold text-ui-600">
          Adam&apos;s Current PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(digitsOnly(e.target.value))}
            className={`mt-1 ${fieldClass}`}
          />
        </label>
      )}
      <input type="text" autoComplete="username" value="Adam" readOnly hidden />
      <label className="block text-xs font-semibold text-ui-600">
        Choose Adam&apos;s New PIN
        <input
          {...pinInput}
          autoComplete="new-password"
          value={code}
          onChange={(e) => setCode(digitsOnly(e.target.value))}
          className={`mt-1 ${fieldClass}`}
        />
        <span className="mt-1 block font-normal text-[11px] text-ui-500">
          4 digits. It can be the same as now.
        </span>
      </label>
      <label className="block text-xs font-semibold text-ui-600">
        Adam&apos;s New PIN Again
        <input
          {...pinInput}
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(digitsOnly(e.target.value))}
          className={`mt-1 ${fieldClass}`}
        />
      </label>
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || !code || !again} className={mainButton}>
        {busy ? 'Turning on...' : 'Turn On Personal Sign-Ins'}
      </button>
    </form>
  );
}

/** Turns on personal sign-ins, and after that, manages who can use the app. */
export default function PeopleModal({
  myId,
  askPin,
  apiFetch,
  onTurnedOn,
  onClose,
}: {
  /** Null until personal sign-ins are on. */
  myId: string | null;
  /** Ask for Adam's current PIN, because this phone has not entered it. */
  askPin: boolean;
  apiFetch: ApiFetch;
  onTurnedOn: () => void;
  onClose: () => void;
}) {
  const [people, setPeople] = useState<PersonRow[] | null>(null);
  const [codes, setCodes] = useState<StarterCode[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/people', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setPeople(json.people);
    } catch {
      setError('Could not load people. Check your connection.');
    }
  }, [apiFetch]);

  useEffect(() => {
    if (myId) load();
  }, [myId, load]);

  /** Resolves to what went wrong, or null when it was saved. */
  const save = async (body: Record<string, unknown>): Promise<string | null> => {
    if (busy) return 'Still saving. Try again.';
    setBusy(true);
    setError(null);
    const result = await postPeople(apiFetch, body);
    if (result.codes) setCodes(result.codes);
    await load();
    setBusy(false);
    return result.error ?? null;
  };
  const change = async (body: Record<string, unknown>) => {
    const message = await save(body);
    if (message) setError(message);
    return message === null;
  };

  const finishCodes = () => {
    setCodes(null);
    if (!myId) onTurnedOn();
  };

  return (
    <div className="above-keyboard fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <div
        role="dialog"
        aria-label="People"
        className="bg-ui-0 w-full max-w-md rounded-2xl p-4 shadow-2xl space-y-4 max-h-full overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ui-900">
            {codes ? 'Starter PINs' : myId ? 'People' : 'Personal Sign-Ins'}
          </h2>
          {/* Closing would lose the PINs, so they have their own button. */}
          {!codes && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close people"
              className="p-1 text-ui-400 hover:text-ui-600"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {codes ? (
          <StarterCodes codes={codes} onDone={finishCodes} />
        ) : !myId ? (
          <SetUp askPin={askPin} apiFetch={apiFetch} onCodes={setCodes} />
        ) : (
          <>
            {!people && !error && <p className="text-xs text-ui-500">Loading...</p>}
            <ul className="rounded-xl border border-ui-200 divide-y divide-ui-100">
              {(people ?? []).map((person) => {
                const isMe = person.id === myId;
                const open = openId === person.id;
                const status = !person.active
                  ? 'Turned off'
                  : person.waiting
                    ? 'Has a starter PIN'
                    : null;
                return (
                  <li key={person.id}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => {
                        setOpenId(open ? null : person.id);
                        setResetId(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-3 text-left"
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${DOTS[person.color]}`} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-ui-900">
                          {person.name}
                          {isMe && ' (you)'}
                        </span>
                        {status && <span className="block text-[11px] text-ui-500">{status}</span>}
                      </span>
                      <span className="text-xs font-semibold text-ui-600">
                        {person.admin && 'Admin'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-ui-400 transition ${open ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {open && (
                      <div className="px-3 pb-3 space-y-3">
                        <Details
                          key={`${person.name} ${person.color}`}
                          person={person}
                          people={people ?? []}
                          busy={busy}
                          onSave={(name, color) =>
                            save({ action: 'details', id: person.id, name, color })
                          }
                        />
                        <Switch
                          on={person.beta_budgets}
                          label="Can Start Budgets"
                          about="Monthly ones, and short-term ones for a trip or event. When off, they keep the ones they have and any shared with them."
                          onChange={(on) =>
                            change({ action: 'beta_budgets', id: person.id, on })
                          }
                        />
                      </div>
                    )}
                    {open && !isMe && (
                      <div className="px-3 pb-3 space-y-3">
                        <Switch
                          on={person.active}
                          label="Can Sign In"
                          about="Off signs them out. Their spending is kept."
                          onChange={(on) => change({ action: 'update', id: person.id, active: on })}
                        />
                        <Switch
                          on={person.admin}
                          label="App Admin"
                          about="Adds people and resets PINs. Manages Home, and every other budget they are in."
                          onChange={(on) => change({ action: 'update', id: person.id, admin: on })}
                        />
                        {resetId === person.id ? (
                          <div className="rounded-xl bg-ui-100 p-3 space-y-2">
                            <p className="text-xs text-ui-700">
                              {person.name}&apos;s old PIN stops working and their phones are
                              signed out. Spending is kept.
                            </p>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setResetId(null);
                                  change({ action: 'reset_code', id: person.id });
                                }}
                                className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                              >
                                Make New PIN
                              </button>
                              <button
                                type="button"
                                onClick={() => setResetId(null)}
                                className={`flex-1 ${smallButton}`}
                              >
                                Keep Old PIN
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setResetId(person.id)}
                            className={`w-full ${smallButton}`}
                          >
                            New Starter PIN
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {adding ? (
              <form
                className="space-y-3 rounded-xl border border-ui-200 p-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await change({ action: 'add', name: newName })) {
                    setAdding(false);
                    setNewName('');
                  }
                }}
              >
                <label className="block text-xs font-semibold text-ui-600">
                  Name
                  <input
                    type="text"
                    autoFocus
                    autoComplete="off"
                    maxLength={20}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className={`mt-1 ${fieldClass}`}
                  />
                </label>
                <p className="text-[11px] text-ui-500">
                  They start with only their own spending. To add them to a budget, open that
                  budget&apos;s settings and tap Add People.
                </p>
                <button type="submit" disabled={busy || !newName.trim()} className={mainButton}>
                  Add Person
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className={`w-full flex items-center justify-center gap-1.5 ${smallButton}`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add Someone
              </button>
            )}
            {error && (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
