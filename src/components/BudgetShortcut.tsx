'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { postPeople } from '@/components/PeopleModal';
import {
  actionClass,
  noteClass,
  SettingError,
  SettingRow,
  SettingsGroup,
  useRowSave,
} from '@/components/SettingsParts';

type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

const mainClass =
  'flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2.5 text-sm font-semibold text-accent-ink disabled:opacity-50';

/** A link that adds to this one budget from an iPhone Shortcut. */
export default function BudgetShortcut({
  id,
  name,
  isTrip = false,
  hasOldKey = false,
  isOn,
  apiFetch,
  onChanged,
}: {
  id: string;
  name: string;
  /** A short-term budget, where each thing has a type. */
  isTrip?: boolean;
  /** Whether they have the key from before each budget had a link. It still works. */
  hasOldKey?: boolean;
  /** Undefined until it is known. */
  isOn: boolean | undefined;
  apiFetch: ApiFetch;
  onChanged: () => Promise<void>;
}) {
  // Kept here so the link is still there after closing and opening the row.
  const [link, setLink] = useState<string | null>(null);
  return (
    <SettingsGroup title="iPhone">
      <SettingRow label="iPhone Shortcut" value={isOn === undefined ? '' : isOn ? 'On' : 'Off'}>
        {isOn !== undefined && (
          <Setup
            id={id}
            name={name}
            isTrip={isTrip}
            hasOldKey={hasOldKey}
            isOn={isOn}
            link={link}
            onLink={setLink}
            apiFetch={apiFetch}
            onChanged={onChanged}
          />
        )}
      </SettingRow>
    </SettingsGroup>
  );
}

function Setup({
  id,
  name,
  isTrip,
  hasOldKey,
  isOn,
  link,
  onLink,
  apiFetch,
  onChanged,
}: {
  id: string;
  name: string;
  isTrip: boolean;
  hasOldKey: boolean;
  isOn: boolean;
  link: string | null;
  onLink: (link: string | null) => void;
  apiFetch: ApiFetch;
  onChanged: () => Promise<void>;
}) {
  const { busy, error, run } = useRowSave();
  const [asked, setAsked] = useState<'new' | 'off' | null>(null);
  const [copied, setCopied] = useState(false);
  const [onIPhone, setOnIPhone] = useState(false);
  useEffect(() => setOnIPhone(/iPhone|iPad/.test(navigator.userAgent)), []);

  const save = (on: boolean) => {
    setAsked(null);
    setCopied(false);
    run(async () => {
      const result = await postPeople(apiFetch, { action: 'budget_key', budget: id, on });
      if (result.error) return result.error;
      onLink(result.key ? `${window.location.origin}/api/add?key=${result.key}&entry=` : null);
      await onChanged();
      return null;
    }, true);
  };
  const copy = () => {
    if (!link) return;
    run(async () => {
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        return null;
      } catch {
        return 'Could not copy. Hold the link below to copy it.';
      }
    }, true);
  };

  if (!isOn && !link) {
    return (
      <>
        <p className={noteClass}>
          Adds to {name} from your Home Screen or Siri, without opening HomeKart.
          {hasOldKey &&
            ' A Shortcut you already have with your iPhone Shortcuts Key keeps working.'}
        </p>
        <button type="button" disabled={busy} onClick={() => save(true)} className={mainClass}>
          Make My Link
        </button>
        <SettingError text={error} />
      </>
    );
  }

  const step = (number: number, text: React.ReactNode) => (
    <li className="flex gap-2.5 py-2">
      <span
        aria-hidden
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ui-100 text-[11px] font-bold text-ui-700"
      >
        {number}
      </span>
      <span className="min-w-0">{text}</span>
    </li>
  );
  return (
    <>
      {link ? (
        <>
          <button type="button" disabled={busy} onClick={copy} className={mainClass}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Link Copied' : 'Copy My Link'}
          </button>
          <code className="block select-all break-all rounded-lg bg-ui-100 p-2 text-[11px] text-ui-900">
            {link}
          </code>
          <p className={noteClass}>
            Copy it now, it won&apos;t be shown again. Keep it to yourself: it adds to {name} under
            your name, and can&apos;t see or change anything.
          </p>
        </>
      ) : (
        <p className={noteClass}>
          Your link adds to {name}. It was shown once, so make a new one if you need it again.
        </p>
      )}
      {onIPhone ? (
        <a href="shortcuts://" className={actionClass}>
          Open the Shortcuts App
        </a>
      ) : (
        <p className={noteClass}>Do this on your iPhone, so the link is copied there.</p>
      )}
      <h4 className="pt-1 text-xs font-bold text-ui-900">Set It Up Once</h4>
      <ol className="divide-y divide-ui-100 text-xs leading-snug text-ui-700">
        {step(
          1,
          <>
            In Shortcuts, tap <strong>+</strong> and add <strong>Ask for Input</strong>.
          </>
        )}
        {step(
          2,
          <>
            Add <strong>Get Contents of URL</strong>. Paste the link, then put{' '}
            <strong>Ask for Input</strong> right after it, with no space.
          </>
        )}
        {step(
          3,
          <>
            Add <strong>Show Notification</strong> with <strong>Contents of URL</strong>, so you see
            it was added.
          </>
        )}
        {step(
          4,
          <>
            Name it, such as <strong>{name}</strong>, and add it to your Home Screen.
          </>
        )}
      </ol>
      <p className={noteClass}>
        {isTrip
          ? 'Type what it was, the price and the type: Dinner 420 food. The types are travel, accommodation, food, gifts, shopping and medical. With none it goes under Misc.'
          : 'Type what it was and the price: Eggs, chicken 210.'}
      </p>
      <p className={noteClass}>
        Already have a Shortcut like this? Duplicate it and paste this link over the old one.
      </p>
      {asked && <p className={noteClass}>The link you have now stops working in your Shortcut.</p>}
      <div className="flex gap-2">
        {asked ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => save(asked === 'new')}
              className={actionClass}
            >
              {asked === 'new' ? 'Replace Old Link' : 'Turn It Off'}
            </button>
            <button type="button" onClick={() => setAsked(null)} className={actionClass}>
              Keep It
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setAsked('new')}
              className={actionClass}
            >
              Make a New Link
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setAsked('off')}
              className={actionClass}
            >
              Turn Off
            </button>
          </>
        )}
      </div>
      <SettingError text={error} />
    </>
  );
}
