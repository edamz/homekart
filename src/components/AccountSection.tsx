'use client';

import React, { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, LogOut, Users, Wallet } from 'lucide-react';
import { postPeople } from '@/components/PeopleModal';
import { addPasskey, canUsePasskey, removePasskeys } from '@/lib/passkey';
import { DOTS } from '@/lib/themes';
import { listLabel } from '@/components/ListPicker';
import { canSeeHome, type EnvKey, type Me, type OpenList, type PersonColor } from '@/lib/people-types';

interface AccountSectionProps {
  me: Me;
  lists: OpenList[];
  envKey: EnvKey;
  onSwitchEnv: (next: EnvKey) => void;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  part: string | null;
  onOpenPart: () => void;
  onOpenPeople: () => void;
  onChangeCode: () => void;
  onSignOut: () => void;
}

const buttonClass =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5';

/** Who is signed in, which list is open, and who else may open theirs. */
export default function AccountSection({
  me,
  lists,
  envKey,
  onSwitchEnv,
  apiFetch,
  part,
  onOpenPart,
  onOpenPeople,
  onChangeCode,
  onSignOut,
}: AccountSectionProps) {
  const [others, setOthers] = useState<Array<{ id: string; name: string; color: PersonColor }>>([]);
  const [sharedWith, setSharedWith] = useState<Record<string, string[]>>({});
  const [hasKey, setHasKey] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState(false);
  /** Null until known, or when this phone can't do it. */
  const [passkeyOn, setPasskeyOn] = useState<boolean | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = lists.find((list) => list.id === envKey);

  useEffect(() => {
    apiFetch('/api/people', { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setOthers(
          json.people.filter(
            (person: { id: string; active?: boolean }) =>
              person.id !== me.id && person.active !== false
          )
        );
        setSharedWith(json.shared_with);
        setHasKey(json.has_shortcut_key);
        if (await canUsePasskey()) setPasskeyOn(json.has_passkey);
      })
      .catch(() => setError('Could not load your account. Check your connection.'));
  }, [apiFetch, me.id]);

  const share = async (id: string, on: boolean) => {
    setError(null);
    const result = await postPeople(apiFetch, { action: 'share', list: envKey, id, on });
    if (result.error) setError(result.error);
    else {
      setSharedWith((all) => ({
        ...all,
        [envKey]: [...(all[envKey] ?? []).filter((other) => other !== id), ...(on ? [id] : [])],
      }));
    }
  };

  const changePasskey = async (on: boolean) => {
    setPasskeyBusy(true);
    setError(null);
    const message = await (on ? addPasskey(apiFetch) : removePasskeys(apiFetch));
    if (message) setError(message);
    else setPasskeyOn(on);
    setPasskeyBusy(false);
  };

  const makeKey = async () => {
    setConfirmKey(false);
    setError(null);
    const result = await postPeople(apiFetch, { action: 'shortcut_key' });
    if (result.error) setError(result.error);
    else {
      setNewKey(result.key ?? null);
      setHasKey(true);
    }
  };

  return (
    <div className="pb-3 border-b border-ui-100 space-y-3">
      <div className="flex items-center gap-2">
        <span className={`w-2.5 h-2.5 rounded-full ${DOTS[me.color]}`} />
        <span className="text-sm font-bold text-ui-900">Signed in as {me.name}</span>
      </div>
      {part && (
        <button type="button" onClick={onOpenPart} className={`w-full ${buttonClass}`}>
          <Wallet className="w-3.5 h-3.5" />
          My Part for {part}
        </button>
      )}
      {me.home_list && (
        <p className="text-[11px] text-ui-500">
          Everyone in the home budget can see new entries in your list. Separate budgets stay private.
        </p>
      )}
      {!me.home_list && !canSeeHome(me.role) && me.role !== 'separate' && (
        <p className="text-[11px] text-ui-500">
          Whoever runs the home budget can see your monthly total and budget, but not your entries.
        </p>
      )}

      {lists.length > 1 && (
        <div>
          <span className="block text-xs font-bold text-ui-700 mb-1">Open List</span>
          <div className="flex flex-wrap gap-1.5">
            {lists.map((list) => (
              <button
                key={list.id}
                type="button"
                aria-pressed={list.id === envKey}
                onClick={() => onSwitchEnv(list.id)}
                className={`inline-flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold border ${
                  list.id === envKey
                    ? 'border-ui-500 bg-ui-100 text-ui-900'
                    : 'border-ui-200 text-ui-600'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${DOTS[list.color]}`} />
                {listLabel(list)}
              </button>
            ))}
          </div>
        </div>
      )}

      {others.length > 0 && current?.own && (
        <div>
          <span className="block text-xs font-bold text-ui-700">{current.budget_of ? `Share ${current.name} With` : 'Share My List With'}</span>
          <p className="text-[11px] text-ui-500 mb-1.5">
            They can see and change everything in it, including To Buy and past months.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {others.map((person) => {
              const on = (sharedWith[envKey] ?? []).includes(person.id);
              return (
                <button
                  key={person.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={`Share with ${person.name}`}
                  onClick={() => share(person.id, !on)}
                  className={`py-1.5 px-3 rounded-lg text-xs font-semibold border ${
                    on
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-ui-300 text-ui-600'
                  }`}
                >
                  {on && '✓ '}
                  {person.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <span className="block text-xs font-bold text-ui-700">Key for iPhone Shortcuts</span>
        {newKey ? (
          <>
            <p className="text-[11px] text-ui-500 mb-1">
              Copy it now, it won&apos;t be shown again. It only adds to your own list, not a separate budget.
            </p>
            <code className="block select-all break-all rounded-lg bg-ui-100 p-2 text-[11px] text-ui-900">
              {newKey}
            </code>
          </>
        ) : confirmKey ? (
          <div className="mt-1 flex gap-2">
            <button type="button" onClick={makeKey} className={buttonClass}>
              Replace Old Key
            </button>
            <button type="button" onClick={() => setConfirmKey(false)} className={buttonClass}>
              Keep It
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => (hasKey ? setConfirmKey(true) : makeKey())}
            className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 underline underline-offset-2"
          >
            {hasKey ? 'Make a New Key' : 'Make My Key'}
          </button>
        )}
      </div>

      {passkeyOn !== null && (
        <div>
          <span className="flex items-center gap-1.5 text-xs font-bold text-ui-700">
            <Fingerprint className="w-3.5 h-3.5" />
            Fingerprint or Face ID
          </span>
          <p className="mt-0.5 text-[11px] text-ui-500">
            {passkeyOn
              ? 'On. You can sign in without your PIN, which still works too.'
              : 'Sign in with your phone instead of typing your PIN.'}
          </p>
          <div className="flex gap-4">
            <button
              type="button"
              disabled={passkeyBusy}
              onClick={() => changePasskey(true)}
              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 underline underline-offset-2 disabled:opacity-50"
            >
              {passkeyOn ? 'Add This Phone' : 'Set Up'}
            </button>
            {passkeyOn && (
              <button
                type="button"
                disabled={passkeyBusy}
                onClick={() => changePasskey(false)}
                className="text-[11px] font-semibold text-ui-600 underline underline-offset-2 disabled:opacity-50"
              >
                Turn Off on All Phones
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        {me.role === 'admin' && (
          <button type="button" onClick={onOpenPeople} className={buttonClass}>
            <Users className="w-3.5 h-3.5" />
            People
          </button>
        )}
        <button type="button" onClick={onChangeCode} className={buttonClass}>
          <KeyRound className="w-3.5 h-3.5" />
          Change PIN
        </button>
        <button type="button" onClick={onSignOut} className={buttonClass}>
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );
}
