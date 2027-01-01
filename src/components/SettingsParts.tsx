'use client';

import AmountInput from '@/components/AmountInput';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { dateClass, fieldClass } from '@/components/TripForm';
import type { PersonColor } from '@/lib/people-types';
import { NAME_PILLS } from '@/lib/themes';

// Every settings page is made of these, so the same kind of setting always looks
// and works the same.

export const actionClass =
  'flex w-full items-center justify-center gap-1.5 rounded-xl border border-ui-300 px-3 py-2 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
export const noteClass = 'text-[11px] leading-snug text-ui-500';

const OpenRow = createContext<{ open: string | null; setOpen: (row: string | null) => void }>({
  open: null,
  setOpen: () => undefined,
});

export function SettingsWindow({
  title,
  about,
  startOpen = null,
  onClose,
  children,
}: {
  title: string;
  about?: string;
  /** The row that is open to begin with. */
  startOpen?: string | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="above-keyboard fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 sm:pt-12">
      <div
        role="dialog"
        aria-label={title}
        className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-ui-50 shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-ui-50 px-4 pb-1 pt-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-ui-900">{title}</h2>
            {about && <p className={noteClass}>{about}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="shrink-0 p-1 text-ui-400 hover:text-ui-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 px-3 pb-4 pt-1">
          <OpenRow.Provider value={{ open, setOpen }}>{children}</OpenRow.Provider>
        </div>
      </div>
    </div>
  );
}

export function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="px-1 pb-1 text-xs font-bold text-ui-500">{title}</h3>
      <div className="divide-y divide-ui-100 rounded-xl border border-ui-200 bg-ui-0">
        {children}
      </div>
    </section>
  );
}

const rowClass = 'flex min-h-[2.75rem] w-full items-center gap-3 px-3 py-2.5 text-left';

function RowText({ label, value, dot }: { label: string; value?: string; dot?: string }) {
  return (
    <>
      <span className="shrink-0 text-sm font-semibold text-ui-900">{label}</span>
      <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs text-ui-500">
        {dot && <span className={`h-3 w-3 shrink-0 rounded-full ${dot}`} />}
        {value && <span className="truncate">{value}</span>}
      </span>
    </>
  );
}

/** Shows how it is set, and opens right where it was tapped. */
export function SettingRow({
  label,
  value,
  dot,
  children,
}: {
  label: string;
  value?: string;
  /** The colour it is set to. */
  dot?: string;
  children: React.ReactNode;
}) {
  const { open, setOpen } = useContext(OpenRow);
  const isOpen = open === label;
  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen(isOpen ? null : label)}
        className={rowClass}
      >
        <RowText label={label} value={value} dot={dot} />
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ui-400 transition ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && <div className="space-y-2 px-3 pb-3">{children}</div>}
    </div>
  );
}

interface PersonShown {
  name: string;
  color: PersonColor;
  /** What they may do. */
  value?: string;
}

function PersonText({ name, color, value }: PersonShown) {
  return (
    <>
      <span
        className={`min-w-0 truncate rounded-full border border-current px-3 py-1 text-xs font-semibold ${NAME_PILLS[color]}`}
      >
        {name}
      </span>
      <span className="ml-auto shrink-0 text-xs font-semibold text-ui-600">{value}</span>
    </>
  );
}

/** Someone in a budget, in their own colour, opening like any other row. */
export function PersonRow({ children, ...person }: PersonShown & { children: React.ReactNode }) {
  const { open, setOpen } = useContext(OpenRow);
  const id = `person:${person.name}`;
  const isOpen = open === id;
  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen(isOpen ? null : id)}
        className={rowClass}
      >
        <PersonText {...person} />
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ui-400 transition ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && <div className="space-y-3 px-3 pb-3">{children}</div>}
    </div>
  );
}

/** The same, for someone whose part in it can't be changed. */
export function PersonLine(person: PersonShown) {
  return (
    <div className={rowClass}>
      <PersonText {...person} />
    </div>
  );
}

/** A few choices side by side, with a line about the chosen one. */
export function Choices<T extends string>({
  title,
  label,
  options,
  value,
  disabled = false,
  onChange,
}: {
  title: string;
  label: string;
  options: Partial<Record<T, { label: string; about: string }>>;
  value: T;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-xs font-semibold text-ui-700">{title}</span>
      <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-ui-100 p-1">
        {(Object.keys(options) as T[]).map((option) => (
          <button
            key={option}
            type="button"
            disabled={disabled}
            aria-pressed={value === option}
            onClick={() => value !== option && onChange(option)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
              value === option ? 'bg-accent text-accent-ink' : 'text-ui-600'
            }`}
          >
            {options[option]?.label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-ui-500">{options[value]?.about}</p>
    </div>
  );
}

/** Goes somewhere else, or does something at once. */
export function ActionRow({
  label,
  value,
  dot,
  disabled = false,
  onClick,
}: {
  label: string;
  value?: string;
  dot?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`${rowClass} disabled:opacity-50`}
    >
      <RowText label={label} value={value} dot={dot} />
      <ChevronRight className="h-4 w-4 shrink-0 text-ui-400" />
    </button>
  );
}

export function Toggle({
  on,
  label,
  disabled = false,
  onColor = 'bg-accent',
  onToggle,
}: {
  on: boolean;
  label: string;
  disabled?: boolean;
  onColor?: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
        on ? onColor : 'bg-ui-300'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white transition ${
          on ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function SwitchRow({
  label,
  about,
  error,
  ...toggle
}: React.ComponentProps<typeof Toggle> & { about?: string; error?: string | null }) {
  return (
    <div className="px-3 py-2.5">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <span>
          <span className="block text-sm font-semibold text-ui-900">{label}</span>
          {about && <span className={`block ${noteClass}`}>{about}</span>}
        </span>
        <Toggle label={label} {...toggle} />
      </div>
      <SettingError text={error ?? null} />
    </div>
  );
}

/** Notifications on this device for one list. */
export interface PushSetting {
  supported: boolean;
  enabled: boolean;
  busy: boolean;
  error: string | null;
  toggle: () => void;
}

export function SettingError({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {text}
    </p>
  ) : null;
}

/** Something that is saved, and what went wrong if it wasn't. */
export type Save<T> = (value: T) => Promise<string | null>;

/** Saves from an open row, which closes once it is saved. */
export function useRowSave() {
  const { setOpen } = useContext(OpenRow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<string | null>, keepOpen = false) => {
    if (busy) return;
    setBusy(true);
    const problem = await work();
    setBusy(false);
    setError(problem);
    if (!problem && !keepOpen) setOpen(null);
  };
  return { busy, error, run };
}

export function SaveButton({ busy, disabled = false }: { busy: boolean; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="shrink-0 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink disabled:opacity-50"
    >
      {busy ? 'Saving...' : 'Save'}
    </button>
  );
}

/** A name, an amount or a date: one box and Save. */
export function FieldRow({
  label,
  shown,
  value,
  type = 'text',
  placeholder,
  maxLength,
  required = false,
  note,
  onSave,
}: {
  label: string;
  /** What the closed row says. */
  shown: string;
  value: string;
  type?: 'text' | 'number' | 'date';
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  note?: string;
  onSave: Save<string>;
}) {
  return (
    <SettingRow label={label} value={shown}>
      <Field {...{ label, value, type, placeholder, maxLength, required, note, onSave }} />
    </SettingRow>
  );
}

function Field({
  label,
  value,
  type,
  note,
  onSave,
  ...input
}: Omit<React.ComponentProps<typeof FieldRow>, 'shown'>) {
  const [text, setText] = useState(value);
  const { busy, error, run } = useRowSave();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => onSave(text.trim()));
      }}
    >
      <div className="flex gap-2">
        {type === 'number' ? (
          <AmountInput
            {...input}
            aria-label={label}
            autoFocus
            value={text}
            onValue={setText}
            className={`${fieldClass} flex-1 focus:border-accent-edge`}
          />
        ) : (
          <input
            {...input}
            type={type}
            aria-label={label}
            autoFocus={type !== 'date'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={`${type === 'date' ? dateClass : fieldClass} flex-1 focus:border-accent-edge`}
          />
        )}
        <SaveButton busy={busy} disabled={input.required && !text.trim()} />
      </div>
      {note && <p className={noteClass}>{note}</p>}
      <SettingError text={error} />
    </form>
  );
}

/** Always last, always red, and always asks twice. */
export function DangerRow({
  label,
  confirm,
  note,
  children,
  onConfirm,
}: {
  label: string;
  confirm: string;
  note: string;
  /** Something to choose first. */
  children?: React.ReactNode;
  onConfirm: () => Promise<string | null>;
}) {
  const { open, setOpen } = useContext(OpenRow);
  const { busy, error, run } = useRowSave();
  const isOpen = open === label;
  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen(isOpen ? null : label)}
        className={`${rowClass} text-sm font-semibold text-rose-600 dark:text-rose-300`}
      >
        {label}
      </button>
      {isOpen && (
        <div className="space-y-2 px-3 pb-3">
          <p className={noteClass}>{note}</p>
          {children}
          <button
            type="button"
            disabled={busy}
            onClick={() => run(onConfirm)}
            className="w-full rounded-xl bg-rose-600 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {confirm}
          </button>
          <SettingError text={error} />
        </div>
      )}
    </div>
  );
}
