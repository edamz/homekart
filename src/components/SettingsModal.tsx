'use client';

import React from 'react';
import { X, Lock, Trash2 } from 'lucide-react';
import BackupSection from '@/components/BackupSection';

type EnvKey = 'mine' | 'spouse';
type ExportThemeKey = 'emerald' | 'classic' | 'midnight' | 'receipt';

interface SettingsModalProps {
  ui: {
    name: string;
    btnPrimary: string;
    focusBorder: string;
    toggleOn: string;
  };
  envKey: EnvKey;
  onSwitchEnv: (next: EnvKey) => void;
  isMineShared: boolean;
  setIsMineShared: React.Dispatch<React.SetStateAction<boolean>>;
  hasMinePin: boolean;
  removePin: boolean;
  setRemovePin: React.Dispatch<React.SetStateAction<boolean>>;
  pinInput: string;
  setPinInput: (v: string) => void;
  budgetInput: string;
  setBudgetInput: (v: string) => void;
  budgetInputRef?: React.Ref<HTMLInputElement>;
  pinnedStaplesInput: string;
  setPinnedStaplesInput: (v: string) => void;
  autoHideBinIcon: boolean;
  onToggleAutoHideBin: () => void;
  trashedCount: number;
  onOpenTrash: () => void;
  exportTheme: ExportThemeKey;
  exportThemes: Record<ExportThemeKey, { name: string }>;
  onSelectTheme: (key: ExportThemeKey) => void;
  push: {
    supported: boolean;
    enabled: boolean;
    busy: boolean;
    error: string | null;
    toggle: () => void;
  };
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
  onSwitchEnv,
  isMineShared,
  setIsMineShared,
  hasMinePin,
  removePin,
  setRemovePin,
  pinInput,
  setPinInput,
  budgetInput,
  setBudgetInput,
  budgetInputRef,
  pinnedStaplesInput,
  setPinnedStaplesInput,
  autoHideBinIcon,
  onToggleAutoHideBin,
  trashedCount,
  onOpenTrash,
  exportTheme,
  exportThemes,
  onSelectTheme,
  push,
  apiFetch,
  onRestored,
  savingBudget,
  error,
  onSubmit,
  onClose,
}: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
      <form
        onSubmit={onSubmit}
        className="bg-white w-full max-w-md rounded-2xl p-4 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="pb-2 border-b border-slate-100 space-y-2.5">
          <span className="block text-xs font-bold text-slate-700">
            Active Environment
          </span>
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => onSwitchEnv('mine')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition ${
                envKey === 'mine'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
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
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Amee (Violet)
            </button>
          </div>

          {envKey === 'mine' && (
            <div className="flex items-center justify-between pt-1">
              <div>
                <span className="block text-xs font-bold text-slate-700">
                  Share &ldquo;Adam&rdquo; Environment
                </span>
                <span className="text-[11px] text-slate-500">
                  Allow Amee to view &amp; edit your list
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMineShared((prev) => !prev)}
                aria-pressed={isMineShared}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                  isMineShared ? 'bg-emerald-600' : 'bg-slate-300'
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
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Adam Environment PIN (Optional)
              </label>
              <p className="text-[11px] text-slate-500 mb-1.5">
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
                className="w-full disabled:opacity-50 border border-slate-300 rounded-xl p-2 text-sm text-slate-900 tracking-widest focus:outline-none focus:border-emerald-600"
              />
              {hasMinePin && (
                <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-600">
                  <input
                    type="checkbox"
                    checked={removePin}
                    onChange={(e) => {
                      setRemovePin(e.target.checked);
                      setPinInput('');
                    }}
                  />
                  Remove PIN when I save
                </label>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Monthly Budget ({ui.name})
          </label>
          <p className="text-[11px] text-slate-500 mb-2">
            Synced across your iPhone and PC. Leave blank or 0 to hide the
            budget bar.
          </p>
          <input
            ref={budgetInputRef}
            type="number"
            inputMode="decimal"
            value={budgetInput}
            onChange={(e) => setBudgetInput(e.target.value)}
            placeholder="e.g. 3000"
            className={`w-full border border-slate-300 rounded-xl p-2.5 text-base text-slate-900 focus:outline-none ${ui.focusBorder}`}
          />
        </div>

        <div className="pt-2 border-t border-slate-100">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Pinned Quick-Add Staples
          </label>
          <p className="text-[11px] text-slate-500 mb-2">
            Comma-separated items pinned to the front of your chip bar. Synced
            across your devices.
          </p>
          <input
            type="text"
            value={pinnedStaplesInput}
            onChange={(e) => setPinnedStaplesInput(e.target.value)}
            placeholder="e.g. Eggs, Milk, Chicken, Bread"
            className={`w-full border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900 focus:outline-none ${ui.focusBorder}`}
          />
        </div>

        {envKey === 'mine' && (
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-bold text-slate-700">
                  Notifications
                </span>
                <span className="text-[11px] text-slate-500">
                  {push.supported
                    ? 'Shortcut entries, budget alerts and a summary each month'
                    : 'On iPhone, add HomeKart to your Home Screen and open it from there to use this.'}
                </span>
              </div>
              {push.supported && (
                <button
                  type="button"
                  onClick={push.toggle}
                  disabled={push.busy}
                  aria-pressed={push.enabled}
                  aria-label="Notifications"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                    push.enabled ? ui.toggleOn : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      push.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              )}
            </div>
            {push.error && (
              <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                {push.error}
              </p>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <span className="block text-xs font-bold text-slate-700">
                Recycle Bin Icon
              </span>
              <span className="text-[11px] text-slate-500">
                Auto-hide when empty
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleAutoHideBin}
              aria-pressed={autoHideBinIcon}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                autoHideBinIcon ? ui.toggleOn : 'bg-slate-300'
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
            className="w-full py-2 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Open Recycle Bin ({trashedCount})
          </button>
        </div>

        <BackupSection
          envKey={envKey}
          name={ui.name}
          apiFetch={apiFetch}
          onRestored={onRestored}
        />

        <div className="pt-2 border-t border-slate-100">
          <span className="block text-xs font-bold text-slate-700 mb-2">
            Default Export Theme
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(exportThemes) as ExportThemeKey[]).map((key) => {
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
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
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
