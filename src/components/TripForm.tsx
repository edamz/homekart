'use client';

import { figure } from '@/lib/money';
import React, { useState } from 'react';
import SharePills from '@/components/SharePills';
import { partnerOf } from '@/lib/people-types';
import { convert, HOME_CURRENCY, type TripPerson, type TripSplit } from '@/lib/trip-types';
import type { SendTrip } from '@/lib/use-trips';

export interface Look {
  btnPrimary: string;
  btnIcon: string;
  focusBorder: string;
  activeText: string;
  chip: string;
}

export const cardClass = 'bg-ui-0 rounded-xl border border-ui-200 shadow-sm';
export const labelClass = 'block text-xs font-semibold text-ui-600';
export const fieldClass =
  'w-full min-w-0 rounded-xl border border-ui-300 bg-ui-0 p-2.5 text-base font-normal text-ui-900 focus:outline-none';
/** iPhones let a date grow past its box unless its own look is taken off. */
export const dateClass = `${fieldClass} min-h-[2.875rem] appearance-none text-left`;
export const plainButton =
  'rounded-xl border border-ui-300 bg-ui-0 px-3 py-2.5 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
export const mainButton = 'rounded-xl px-3 py-2.5 text-sm font-semibold disabled:opacity-50';

export const SPLITS: Array<{ id: TripSplit; label: string }> = [
  { id: 'none', label: 'Don’t Split' },
  { id: 'person', label: 'Each Person' },
  { id: 'family', label: 'Each Family' },
];

const CURRENCIES = [
  ['USD', 'US Dollar'],
  ['INR', 'Indian Rupee'],
  ['LKR', 'Sri Lankan Rupee'],
  ['AED', 'UAE Dirham'],
  ['AUD', 'Australian Dollar'],
  ['BDT', 'Bangladeshi Taka'],
  ['CNY', 'Chinese Yuan'],
  ['EUR', 'Euro'],
  ['GBP', 'British Pound'],
  ['IDR', 'Indonesian Rupiah'],
  ['JPY', 'Japanese Yen'],
  ['MYR', 'Malaysian Ringgit'],
  ['NPR', 'Nepalese Rupee'],
  ['PKR', 'Pakistani Rupee'],
  ['QAR', 'Qatari Riyal'],
  ['SAR', 'Saudi Riyal'],
  ['SGD', 'Singapore Dollar'],
  ['THB', 'Thai Baht'],
  ['TRY', 'Turkish Lira'],
];

export function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
      {text}
    </p>
  ) : null;
}

/** Asks again before deleting. */
export function DeleteButton({
  label,
  busy,
  onDelete,
}: {
  label: string;
  busy: boolean;
  onDelete: () => void;
}) {
  const [asked, setAsked] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => (asked ? onDelete() : setAsked(true))}
      onBlur={() => setAsked(false)}
      className={
        asked
          ? 'rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-50'
          : 'rounded-xl px-3 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300 disabled:opacity-50'
      }
    >
      {asked ? 'Tap Again to Delete' : label}
    </button>
  );
}

/** How the cost is split, saved or sent by whoever shows it. */
export function SplitPicker({
  members,
  people,
  value,
  disabled = false,
  onChange,
}: {
  members: string[];
  people: TripPerson[];
  value: TripSplit;
  disabled?: boolean;
  onChange: (split: TripSplit) => void;
}) {
  const couple = coupleIn(members);
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name ?? '';
  return (
    <div role="group" aria-label="Split the Cost">
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-ui-100 p-1">
        {SPLITS.filter(({ id }) => id !== 'family' || couple.length > 0).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            disabled={disabled}
            onClick={() => onChange(id)}
            className={`rounded-lg px-1 py-1.5 text-xs font-semibold ${
              value === id ? 'bg-ui-0 text-ui-900 shadow-sm' : 'text-ui-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-ui-500">
        {value === 'none'
          ? 'Nobody owes anybody.'
          : value === 'person'
            ? 'Everyone pays an equal share. Settle Up shows who owes whom.'
            : `${couple.map(nameOf).join(' and ')} pay one share together. Everyone else pays one each.`}
      </p>
    </div>
  );
}

/** Only a couple in it makes a family any different from a person. */
const coupleIn = (members: string[]) =>
  members.filter((id) => members.includes(partnerOf(id) ?? ''));

/** How it can be split between these people. */
export const splitFor = (members: string[], split: TripSplit): TripSplit =>
  members.length < 2
    ? 'none'
    : split === 'family' && coupleIn(members).length === 0
      ? 'person'
      : split;

/** Other money to add amounts in, and what it is worth at home. */
export function CurrencyFields({
  currency,
  rate,
  isNew,
  onChange,
}: {
  currency: string;
  rate: string;
  /** Nothing was added at an earlier rate. */
  isNew: boolean;
  onChange: (currency: string, rate: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-2.5">
        <label className={labelClass}>
          Foreign Currency
          <select
            value={currency}
            onChange={(e) => onChange(e.target.value, '')}
            className={`mt-1 ${fieldClass} focus:border-emerald-600`}
          >
            <option value="">None</option>
            {CURRENCIES.map(([code, label]) => (
              <option key={code} value={code}>
                {code} – {label}
              </option>
            ))}
          </select>
        </label>
        {currency && (
          <label className={labelClass}>
            1 {currency} in {HOME_CURRENCY}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              value={rate}
              onChange={(e) => onChange(currency, e.target.value)}
              placeholder={currency === 'INR' ? 'e.g. 0.18' : 'e.g. 15.42'}
              className={`mt-1 ${fieldClass} focus:border-emerald-600`}
            />
          </label>
        )}
      </div>
      {currency && (
        <p className="text-[11px] text-ui-500">
          {Number(rate) > 0
            ? `100 ${currency} is ${figure(convert(100, Number(rate)))} ${HOME_CURRENCY}. `
            : ''}
          {isNew
            ? `You can still add amounts in ${HOME_CURRENCY} too.`
            : 'A new rate is for what you add from now on.'}
        </p>
      )}
    </div>
  );
}

/** Starts a budget. It is changed in its settings. */
export default function TripForm({
  people,
  myId,
  today,
  ui,
  onSend,
  onDone,
  onCancel,
}: {
  people: TripPerson[];
  myId: string;
  today: string;
  ui: Look;
  onSend: SendTrip;
  /** Called with the budget's id. */
  onDone: (id: string) => void;
  onCancel: (() => void) | null;
}) {
  /** Kept until it is saved, so sending twice cannot start two. */
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [start, setStart] = useState(today);
  const [members, setMembers] = useState<string[]>([myId]);
  const [split, setSplit] = useState<TripSplit>('none');
  const [currency, setCurrency] = useState('');
  const [rate, setRate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const details = { name, budget, start, members, currency, rate };
    const problem = await onSend({
      action: 'start',
      id,
      ...details,
      split: splitFor(members, split),
    });
    setBusy(false);
    setError(problem);
    if (!problem) onDone(id);
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className={labelClass}>
        Name
        <input
          type="text"
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Trip to India"
          className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
        />
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className={labelClass}>
          Budget <span className="font-normal">(Optional)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="e.g. 15000"
            className={`mt-1 ${fieldClass} ${ui.focusBorder}`}
          />
        </label>
        <label className={labelClass}>
          Starts
          <input
            type="date"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className={`mt-1 ${dateClass} ${ui.focusBorder}`}
          />
        </label>
      </div>
      <div>
        <span className={labelClass}>Share With</span>
        <p className="mb-1.5 text-[11px] text-ui-500">
          They can see and add to this budget only. They find it by tapping the budget name at the
          top.
        </p>
        <SharePills
          people={people.filter((person) => person.allowed && person.id !== myId)}
          sharedWith={members}
          onShare={(other, on) =>
            setMembers(on ? [...members, other] : members.filter((member) => member !== other))
          }
        />
      </div>
      {members.length > 1 && (
        <div className="space-y-1.5">
          <span className={labelClass}>Split the Cost</span>
          <SplitPicker
            members={members}
            people={people}
            value={splitFor(members, split)}
            onChange={setSplit}
          />
        </div>
      )}
      <CurrencyFields
        currency={currency}
        rate={rate}
        isNew
        onChange={(nextCurrency, nextRate) => {
          setCurrency(nextCurrency);
          setRate(nextRate);
        }}
      />
      <Problem text={error} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className={`flex-1 ${mainButton} ${ui.btnPrimary}`}
        >
          {busy ? 'Saving...' : 'Start'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={plainButton}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
