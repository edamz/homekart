'use client';

import React, { useEffect, useState } from 'react';
import ColorCircles from '@/components/ColorCircles';
import { postPeople } from '@/components/PeopleModal';
import {
  actionClass,
  ActionRow,
  noteClass,
  SettingError,
  SettingRow,
  SettingsGroup,
  SettingsWindow,
  SwitchRow,
  useRowSave,
  type PushSetting,
} from '@/components/SettingsParts';
import ThemeRow from '@/components/ThemeRow';
import { mainLook } from '@/lib/budget-look';
import { addPasskey, canUsePasskey, removePasskeys } from '@/lib/passkey';
import type { AppTheme, Me } from '@/lib/people-types';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { useAccount } from '@/lib/use-account';

type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

const IMAGE_OPTIONS = (Object.keys(REPORT_THEMES) as ReportThemeKey[]).map((key) => ({
  key,
  name: REPORT_THEMES[key].name,
  className: `${REPORT_THEMES[key].dot} text-white`,
}));

/** Settings for the whole app. They are the same whichever budget is open. */
export default function AppSettings({
  me,
  startOpen,
  part,
  imageTheme,
  onImageTheme,
  push,
  themeTwin,
  hidesEmptyBin,
  onToggleBin,
  onSelectTheme,
  apiFetch,
  onChangeCode,
  onSignOut,
  onOpenSpending,
  onOpenBudgets,
  onOpenPart,
  onOpenPeople,
  onPractice,
  onClose,
}: {
  me: Me;
  startOpen: string | null;
  /** The month they were last sent their own part of the home budget for. */
  part: string | null;
  imageTheme: ReportThemeKey;
  onImageTheme: (key: ReportThemeKey) => void;
  push: PushSetting;
  /** The budget with the same colours as the app. */
  themeTwin?: string;
  hidesEmptyBin: boolean;
  onToggleBin: () => void;
  onSelectTheme: (budget: string | null, theme: AppTheme | null) => void;
  apiFetch: ApiFetch;
  onChangeCode: () => void;
  onSignOut: () => void;
  /** For someone with no budgets, whose header has no name that leads there. */
  onOpenSpending: (() => void) | null;
  onOpenBudgets: () => void;
  onOpenPart: () => void;
  onOpenPeople: () => void;
  onPractice: () => void;
  onClose: () => void;
}) {
  const { account, failed, reload } = useAccount(apiFetch);
  const [canPasskey, setCanPasskey] = useState(false);
  useEffect(() => {
    canUsePasskey().then(setCanPasskey);
  }, []);
  const seesBills = me.bills === 'pay' || me.bills === 'manage';

  return (
    <SettingsWindow
      title="App Settings"
      about={`Signed in as ${me.name}`}
      startOpen={startOpen}
      onClose={onClose}
    >
      {failed && <SettingError text="Could not load your account. Check your connection." />}
      <SettingsGroup title="My Account">
        {part && <ActionRow label="My Part" value={part} onClick={onOpenPart} />}
        <ActionRow label="Change PIN" onClick={onChangeCode} />
        {account && canPasskey && (
          <SettingRow label="Fingerprint or Face ID" value={account.hasPasskey ? 'On' : 'Off'}>
            <Passkey isOn={account.hasPasskey} apiFetch={apiFetch} onChanged={reload} />
          </SettingRow>
        )}
        {account && (
          <SettingRow label="iPhone Shortcuts Key" value={account.hasKey ? 'On' : 'Off'}>
            <ShortcutKey hasKey={account.hasKey} apiFetch={apiFetch} onChanged={reload} />
          </SettingRow>
        )}
        <ActionRow label="Sign Out" onClick={onSignOut} />
      </SettingsGroup>

      {onOpenSpending && (
        <SettingsGroup title="My Spending">
          <ActionRow label="My Spending Settings" onClick={onOpenSpending} />
          {me.can_create_budgets ? (
            <ActionRow label="New Budget" value="Beta" onClick={onOpenBudgets} />
          ) : (
            account !== null &&
            account.removedBudgets.length > 0 && (
              <ActionRow label="Bring Back a Budget" onClick={onOpenBudgets} />
            )
          )}
        </SettingsGroup>
      )}

      <SettingsGroup title="Look">
        <ThemeRow
          budget={null}
          value={me.theme}
          look={mainLook(me)}
          twin={themeTwin}
          onChange={onSelectTheme}
          apiFetch={apiFetch}
        />
        <SettingRow
          label="Saved Images"
          value={REPORT_THEMES[imageTheme].name}
          dot={REPORT_THEMES[imageTheme].dot}
        >
          <ColorCircles
            label="Saved Images"
            options={IMAGE_OPTIONS}
            value={imageTheme}
            onChange={onImageTheme}
          />
          <p className={noteClass}>For reports you save as a picture on this device.</p>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title="Notifications">
        {push.supported ? (
          <SwitchRow
            label="Notifications"
            about={`What your Shortcuts add, budget alerts, ${
              seesBills ? 'bill reminders, ' : ''
            }shared To Buy lists and a summary each month`}
            on={push.enabled}
            disabled={push.busy}
            error={push.error}
            onToggle={push.toggle}
          />
        ) : (
          <p className={`px-3 py-2.5 ${noteClass}`}>
            On iPhone, add HomeKart to your Home Screen and open it from there to use this.
          </p>
        )}
      </SettingsGroup>

      <SettingsGroup title="This Device">
        <SwitchRow label="Hide Empty Recycle Bin" on={hidesEmptyBin} onToggle={onToggleBin} />
        <SettingRow label="To Buy on Home Screen">
          <p className={noteClass}>
            In Safari, open{' '}
            <strong className="select-all break-all font-semibold text-ui-700">
              {window.location.host}/buy
            </strong>
            , then tap Share and Add to Home Screen. That icon opens To Buy, and asks you to sign in
            once.
          </p>
        </SettingRow>
      </SettingsGroup>

      {me.role === 'admin' && (
        <SettingsGroup title="Admin Only">
          <ActionRow label="People" value="Sign-Ins and PINs" onClick={onOpenPeople} />
          <ActionRow label="Practice Mode" value="Made-Up Figures" onClick={onPractice} />
        </SettingsGroup>
      )}
    </SettingsWindow>
  );
}

function Passkey({
  isOn,
  apiFetch,
  onChanged,
}: {
  isOn: boolean;
  apiFetch: ApiFetch;
  onChanged: () => Promise<void>;
}) {
  const { busy, error, run } = useRowSave();
  const change = (on: boolean) =>
    run(async () => {
      const problem = await (on ? addPasskey(apiFetch) : removePasskeys(apiFetch));
      if (!problem) await onChanged();
      return problem;
    }, true);
  return (
    <>
      <p className={noteClass}>
        {isOn
          ? 'On. You can sign in without your PIN, which still works too.'
          : 'Sign in with your phone instead of typing your PIN.'}
      </p>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => change(true)} className={actionClass}>
          {isOn ? 'Add This Phone' : 'Set Up'}
        </button>
        {isOn && (
          <button
            type="button"
            disabled={busy}
            onClick={() => change(false)}
            className={actionClass}
          >
            Turn Off on All Phones
          </button>
        )}
      </div>
      <SettingError text={error} />
    </>
  );
}

function ShortcutKey({
  hasKey,
  apiFetch,
  onChanged,
}: {
  hasKey: boolean;
  apiFetch: ApiFetch;
  onChanged: () => Promise<void>;
}) {
  const { busy, error, run } = useRowSave();
  const [asked, setAsked] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const make = () => {
    setAsked(false);
    run(async () => {
      const result = await postPeople(apiFetch, { action: 'shortcut_key' });
      if (result.error) return result.error;
      setKey(result.key ?? null);
      await onChanged();
      return null;
    }, true);
  };
  if (key) {
    return (
      <>
        <p className={noteClass}>
          Copy it now, it won&apos;t be shown again. It only adds to your own spending. A separate
          or short-term budget has its own link in its settings.
        </p>
        <code className="block select-all break-all rounded-lg bg-ui-100 p-2 text-[11px] text-ui-900">
          {key}
        </code>
      </>
    );
  }
  return (
    <>
      <p className={noteClass}>
        {asked
          ? 'The old key stops working in your Shortcuts.'
          : 'Lets your iPhone Shortcuts add to your own spending.'}
      </p>
      <div className="flex gap-2">
        {asked ? (
          <>
            <button type="button" onClick={make} className={actionClass}>
              Replace Old Key
            </button>
            <button type="button" onClick={() => setAsked(false)} className={actionClass}>
              Keep It
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => (hasKey ? setAsked(true) : make())}
            className={actionClass}
          >
            {hasKey ? 'Make a New Key' : 'Make My Key'}
          </button>
        )}
      </div>
      <SettingError text={error} />
    </>
  );
}
