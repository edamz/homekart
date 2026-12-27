'use client';

import React from 'react';
import { FlaskConical, X, Lock, Trash2, Users } from 'lucide-react';
import AccountSection from '@/components/AccountSection';
import BackupSection from '@/components/BackupSection';
import ThemePicker, { type ThemeTarget } from '@/components/ThemePicker';
import type { ReportThemeKey } from '@/lib/report-themes';
import type { AppTheme, EnvKey, Me, OpenList } from '@/lib/people-types';
import type { TripWithItems } from '@/lib/trip-types';
import type { SendTrip } from '@/lib/use-trips';

interface PushSetting {
  supported: boolean;
  enabled: boolean;
  busy: boolean;
  error: string | null;
  toggle: () => void;
}

function PushSwitch({
  label,
  push,
  ui,
}: {
  label: string;
  push: PushSetting;
  ui: { toggleOn: string };
}) {
  return (
      <button
        type="button"
        onClick={push.toggle}
        disabled={push.busy}
        aria-pressed={push.enabled}
        aria-label={label}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
          push.enabled ? ui.toggleOn : 'bg-ui-300'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
            push.enabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
  );
}

interface SettingsModalProps {
  ui: {
    name: string;
    btnPrimary: string;
    focusBorder: string;
    toggleOn: string;
  };
  envKey: EnvKey;
  /** Who is signed in, or null while personal sign-ins are off. */
  me: Me | null;
  lists: OpenList[];
  /** What a theme can be chosen for, and which budget is open. */
  themeTargets: ThemeTarget[];
  openBudget: string | null;
  onSelectAppTheme: (budget: string | null, theme: AppTheme | null) => void;
  /** The short-term budget that is open, or null. */
  trip: TripWithItems | null;
  onSendTrip: SendTrip;
  /** The month they were last sent their own part of the home budget for. */
  part: string | null;
  onOpenPart: () => void;
  onOpenPeople: () => void;
  /** For admins, to try the home budget with made-up figures. */
  onPractice: () => void;
  onChangeCode: () => void;
  onSignOut: () => void;
  onSwitchEnv: (next: EnvKey) => void;
  isMineShared: boolean;
  setIsMineShared: React.Dispatch<React.SetStateAction<boolean>>;
  hasMinePin: boolean;
  removePin: boolean;
  setRemovePin: React.Dispatch<React.SetStateAction<boolean>>;
  pinInput: string;
  setPinInput: (v: string) => void;
  /** Whoever runs the home budget sets it, so it is left out here. */
  budgetManaged: boolean;
  budgetInput: string;
  setBudgetInput: (v: string) => void;
  budgetInputRef?: React.Ref<HTMLInputElement>;
  pinnedStaplesInput: string;
  setPinnedStaplesInput: (v: string) => void;
  trashedCount: number;
  onOpenTrash: () => void;
  autoHideBinIcon: boolean;
  onToggleAutoHideBin: () => void;
  exportTheme: ReportThemeKey;
  exportThemes: Record<ReportThemeKey, { name: string }>;
  onSelectTheme: (key: ReportThemeKey) => void;
  push: PushSetting;
  /** For the shared Home list. Null while that is off. */
  homePush: PushSetting | null;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onRestored: () => void;
  savingBudget: boolean;
  error: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export default function SettingsModal({
  ui,
  envKey,
  me,
  lists,
  themeTargets,
  openBudget,
  onSelectAppTheme,
  trip,
  onSendTrip,
  part,
  onOpenPart,
  onOpenPeople,
  onPractice,
  onChangeCode,
  onSignOut,
  onSwitchEnv,
  isMineShared,
  setIsMineShared,
  hasMinePin,
  removePin,
  setRemovePin,
  pinInput,
  setPinInput,
  budgetManaged,
  budgetInput,
  setBudgetInput,
  budgetInputRef,
  pinnedStaplesInput,
  setPinnedStaplesInput,
  trashedCount,
  onOpenTrash,
  autoHideBinIcon,
  onToggleAutoHideBin,
  exportTheme,
  exportThemes,
  onSelectTheme,
  push,
  homePush,
  apiFetch,
  onRestored,
  savingBudget,
  error,
  onSubmit,
  onClose,
}: SettingsModalProps) {
  const buyAddress = `${window.location.host}/buy`;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <form
        onSubmit={onSubmit}
        className="bg-ui-0 w-full max-w-md rounded-2xl p-4 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ui-900">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ui-400 hover:text-ui-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {me ? (
          <>
            <AccountSection
              me={me}
              lists={lists}
              envKey={envKey}
              onSwitchEnv={onSwitchEnv}
              apiFetch={apiFetch}
              trip={trip}
              onSendTrip={onSendTrip}
              part={part}
              onOpenPart={onOpenPart}
              onOpenPeople={onOpenPeople}
              onChangeCode={onChangeCode}
              onSignOut={onSignOut}
            />
            <ThemePicker
              me={me}
              targets={themeTargets}
              openId={openBudget}
              onChange={onSelectAppTheme}
              apiFetch={apiFetch}
            />
          </>
        ) : (
          <div className="pb-2 border-b border-ui-100 space-y-2.5">
            <span className="block text-xs font-bold text-ui-700">
              Active Environment
            </span>
            <div className="grid grid-cols-2 gap-1.5 bg-ui-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => onSwitchEnv('mine')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition ${
                  envKey === 'mine'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-ui-600 hover:text-ui-900'
                }`}
              >
                Adam (Emerald)
              </button>
              <button
                type="button"
                onClick={() => onSwitchEnv('spouse')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition ${
                  envKey === 'spouse'
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-ui-600 hover:text-ui-900'
                }`}
              >
                Amee (Violet)
              </button>
            </div>

            {envKey === 'mine' && (
              <div className="flex items-center justify-between pt-1">
                <div>
                  <span className="block text-xs font-bold text-ui-700">
                    Share &ldquo;Adam&rdquo; Environment
                  </span>
                  <span className="text-[11px] text-ui-500">
                    Allow Amee to view &amp; edit your list
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMineShared((prev) => !prev)}
                  aria-pressed={isMineShared}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                    isMineShared ? 'bg-emerald-600' : 'bg-ui-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      isMineShared ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            )}

            {envKey === 'mine' && (
              <div className="pt-1">
                <label className="block text-xs font-bold text-ui-700 mb-1 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-ui-500" />
                  Adam Environment PIN (Optional)
                </label>
                <p className="text-[11px] text-ui-500 mb-1.5">
                  {hasMinePin
                    ? 'A PIN is set. Type a new one to change it, or leave blank to keep it.'
                    : 'When set and sharing is off, each device needs this PIN to open Adam.'}
                </p>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  disabled={removePin}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder={hasMinePin ? 'New PIN (4–6 digits)' : '4–6 digits (optional)'}
                  className="w-full disabled:opacity-50 border border-ui-300 rounded-xl p-2 text-sm text-ui-900 tracking-widest focus:outline-none focus:border-emerald-600"
                />
                {hasMinePin && (
                  <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ui-600">
                    <input
                      type="checkbox"
                      checked={removePin}
                      onChange={(e) => {
                        setRemovePin(e.target.checked);
                        setPinInput('');
                      }}
                    />
                    Remove PIN When I Save
                  </label>
                )}
              </div>
            )}

            {envKey === 'mine' && (
              <div className="pt-1">
                <span className="block text-xs font-bold text-ui-700">Personal Sign-Ins</span>
                <p className="text-[11px] text-ui-500 mb-1.5">
                  Give each person their own PIN and private list, and choose what they can do.
                </p>
                <button
                  type="button"
                  onClick={onOpenPeople}
                  className="w-full py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  Set Up Personal Sign-Ins
                </button>
              </div>
            )}
          </div>
        )}

        {!budgetManaged && (
          <div>
            <label className="block text-xs font-bold text-ui-700 mb-1">
              Monthly Budget ({ui.name})
            </label>
            <p className="text-[11px] text-ui-500 mb-2">
              Synced across your iPhone and PC. Leave blank or 0 to hide the budget bar.
            </p>
            <input
              ref={budgetInputRef}
              type="number"
              inputMode="decimal"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              placeholder="e.g. 3000"
              className={`w-full border border-ui-300 rounded-xl p-2.5 text-base text-ui-900 focus:outline-none ${ui.focusBorder}`}
            />
          </div>
        )}

        <div className={budgetManaged ? '' : 'pt-2 border-t border-ui-100'}>
          <label className="block text-xs font-bold text-ui-700 mb-1">
            Pinned Quick-Add Staples
          </label>
          <p className="text-[11px] text-ui-500 mb-2">
            Comma-separated items pinned to the front of your chip bar. Synced
            across your devices.
          </p>
          <input
            type="text"
            value={pinnedStaplesInput}
            onChange={(e) => setPinnedStaplesInput(e.target.value)}
            placeholder="e.g. Eggs, Milk, Chicken, Bread"
            className={`w-full border border-ui-300 rounded-xl p-2.5 text-sm text-ui-900 focus:outline-none ${ui.focusBorder}`}
          />
        </div>

        <div className="pt-2 border-t border-ui-100">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-bold text-ui-700">
                Notifications
              </span>
              <span className="block pr-3 text-[11px] leading-snug text-ui-500">
                {push.supported
                  ? me || envKey === 'mine'
                    ? `Shortcut entries, budget alerts, ${
                        me?.bills === 'pay' || me?.bills === 'manage' ? 'bill reminders, ' : ''
                      }shared lists and a summary each month`
                    : 'When Adam adds to a shared list'
                  : 'On iPhone, add HomeKart to your Home Screen and open it from there to use this.'}
              </span>
            </div>
            {push.supported && <PushSwitch label="Notifications" push={push} ui={ui} />}
          </div>
          {push.error && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
              {push.error}
            </p>
          )}
          {homePush?.supported && (
            <>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div>
                  <span className="block text-xs font-bold text-ui-700">
                    When Someone Buys Something
                  </span>
                  <span className="text-[11px] text-ui-500">
                    When anyone else adds to the Home list, or buys what you added to To Buy. Each person
                    chooses for their own phone.
                  </span>
                </div>
                <PushSwitch label="When Someone Buys Something" push={homePush} ui={ui} />
              </div>
              {homePush.error && (
                <p
                  role="alert"
                  className="mt-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300"
                >
                  {homePush.error}
                </p>
              )}
            </>
          )}
        </div>

        {me?.role === 'admin' && (
          <div className="pt-2 border-t border-ui-100">
            <span className="block text-xs font-bold text-ui-700">Practice Mode</span>
            <p className="mt-0.5 mb-1.5 text-[11px] leading-snug text-ui-500">
              Try the home budget with made-up figures. Nothing is saved, and nobody is notified.
              Only admins see this.
            </p>
            <button
              type="button"
              onClick={onPractice}
              className="w-full py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Open Practice Mode
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-ui-100">
          <span className="block text-xs font-bold text-ui-700">To Buy on your Home Screen</span>
          <p className="mt-0.5 text-[11px] leading-snug text-ui-500">
            In Safari, open{' '}
            <strong className="font-semibold text-ui-700 select-all break-all">{buyAddress}</strong>, then
            tap Share and Add to Home Screen. That icon opens To Buy, and asks you to sign in once.
          </p>
        </div>

        <div className="pt-2 border-t border-ui-100 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-bold text-ui-700">Recycle Bin Icon</span>
              <span className="text-[11px] text-ui-500">Auto-hide when empty</span>
            </div>
            <button
              type="button"
              onClick={onToggleAutoHideBin}
              aria-pressed={autoHideBinIcon}
              aria-label="Auto-hide Recycle Bin icon when empty"
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                autoHideBinIcon ? ui.toggleOn : 'bg-ui-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                  autoHideBinIcon ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenTrash}
            className="w-full py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Open Recycle Bin ({trashedCount})
          </button>
        </div>

        <BackupSection
          envKey={envKey}
          name={ui.name}
          withHome={me?.role === 'admin' && me.id === envKey}
          apiFetch={apiFetch}
          onRestored={onRestored}
        />

        <div className="pt-2 border-t border-ui-100">
          <span className="block text-xs font-bold text-ui-700 mb-2">
            Default Export Theme
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(exportThemes) as ReportThemeKey[]).map((key) => {
              const item = exportThemes[key];
              const active = exportTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectTheme(key)}
                  className={`py-1.5 px-1 rounded-full text-[11px] font-semibold border transition ${
                    active
                      ? `${ui.btnPrimary} border-transparent`
                      : 'bg-ui-0 text-ui-600 border-ui-300 hover:bg-ui-50'
                  }`}
                >
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={savingBudget}
          className={`w-full py-2.5 rounded-xl ${ui.btnPrimary} disabled:opacity-50 text-sm font-semibold shadow`}
        >
          {savingBudget ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}
