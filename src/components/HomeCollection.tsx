'use client';

import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { fieldClass } from '@/components/SignIn';
import type { HomeMoney } from '@/lib/home-money';
import type { Carry, EnvKey, HomeShare, LastMonth, PersonColor } from '@/lib/people-types';
import { NAME_PILLS } from '@/lib/themes';

const round = (value: number) => Math.round(value * 100) / 100;
const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const saveButton =
  'flex-1 py-2 px-3 rounded-xl bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold';
const pillButton =
  'shrink-0 h-8 px-3 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition active:scale-95 disabled:opacity-50';
const doneClass = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300';
const cardClass = 'bg-ui-0 rounded-xl border border-ui-200 shadow-sm';
const labelClass = 'block text-xs font-semibold text-ui-600';

export type ChangePlan = (body: Record<string, unknown>) => Promise<boolean>;

interface HomeCollectionProps {
  /** Each person in the home budget. A person's own share has their id. */
  people: Array<{ id: EnvKey; name: string; color: PersonColor; active: boolean }>;
  /** What the month is expected to cost, once that is entered. */
  estimate: number | null;
  shares: HomeShare[];
  /** What each person keeps for groceries. */
  gives: Record<EnvKey, number>;
  money: HomeMoney;
  billsTotal: number;
  /** Who the money for bills is sent to. */
  holder: { id: EnvKey; name: string } | null;
  /** The month shown, such as January. */
  month: string;
  /** Set when these amounts come from an earlier month. */
  carriedFrom: string | null;
  /** What was brought over from the month before. */
  carry: Carry | null;
  /** How the month before came out, when that is known. */
  lastMonth: LastMonth | null;
  formatMonth: (monthKey: string) => string;
  canEdit: boolean;
  busy: boolean;
  onChange: ChangePlan;
}

/** The month's budget: what it should cost, who contributes, and what is there for bills. */
export default function HomeCollection(props: HomeCollectionProps) {
  return (
    <div className="space-y-3">
      <Balance {...props} />
      <Estimate {...props} />
      <Contributions {...props} />
      <Pot {...props} />
    </div>
  );
}

function AmountField({
  label,
  value,
  onChange,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <label className={`min-w-0 ${labelClass}`}>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        placeholder="0"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-1 ${fieldClass}`}
      />
    </label>
  );
}

/** Shares out what the month before was short, before this month's budget is set. */
function Balance({
  people,
  shares,
  carry,
  lastMonth,
  holder,
  month,
  formatMonth,
  canEdit,
  busy,
  onChange,
}: HomeCollectionProps) {
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const short = -(carry?.amount ?? lastMonth?.left ?? 0);
  const from = carry?.from ?? lastMonth?.month;
  if (!from || short <= 0) return null;

  const lastName = formatMonth(from).split(' ')[0];
  const isSoFar = carry === null && lastMonth?.so_far === true;
  // An entry added or money sent late changes how that month came out.
  const isOld = carry !== null && lastMonth !== null && lastMonth.left !== carry.amount;
  const rows = [
    ...people
      .filter((person) => person.active || shares.some((share) => share.id === person.id))
      .map(({ id, name, color }) => ({ id, name, color: color as PersonColor | null })),
    ...shares
      .filter((share) => !people.some((person) => person.id === share.id))
      .map(({ id, name }) => ({ id, name, color: null })),
  ].map((row) => ({ ...row, share: shares.find((share) => share.id === row.id) }));
  const adding = rows.filter((row) => row.share?.extra);
  const isOpen = canEdit && (editing || carry === null);
  const covered = round(
    isOpen
      ? rows.reduce((sum, row) => sum + (Number(values[row.id]) || 0), 0)
      : adding.reduce((sum, row) => sum + (row.share?.extra ?? 0), 0)
  );
  const missing = round(short - covered);

  const splitEvenly = () => {
    const paying = rows.filter((row) => (row.share?.amount ?? 0) > 0);
    const between = paying.length > 0 ? paying : rows;
    const part = Math.floor((short * 100) / between.length) / 100;
    setValues(
      Object.fromEntries(
        between.map((row, index) => [
          row.id,
          // The first takes the odd cents, so it adds up exactly.
          String(index === 0 ? round(short - part * (between.length - 1)) : part),
        ])
      )
    );
  };

  return (
    <section aria-label="Balance" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">
          {lastName} {isSoFar ? 'is short so far' : 'came up short'}
        </h2>
        <span className="text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
          {short.toLocaleString()}
        </span>
      </div>
      {isOpen ? (
        <form
          className="mt-0.5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onChange({ action: 'balance', extras: values })) setEditing(false);
          }}
        >
          <p className="text-xs text-ui-500">
            Set what each person adds to make it up. It goes on top of what they send for {month}.
          </p>
          <ul className="mt-2 space-y-2">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3">
                <span
                  className={`min-w-0 truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
                    row.color ? NAME_PILLS[row.color] : 'bg-ui-100 text-ui-700'
                  }`}
                >
                  {row.name}
                </span>
                <span className="w-32 shrink-0">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="0"
                    aria-label={`${row.name} adds`}
                    value={values[row.id] ?? ''}
                    onChange={(e) => setValues({ ...values, [row.id]: e.target.value })}
                    className={`text-right tabular-nums ${fieldClass}`}
                  />
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={splitEvenly}
              className="py-1 font-semibold text-emerald-700 dark:text-emerald-300"
            >
              Split evenly
            </button>
            <span
              role="status"
              className={`font-semibold tabular-nums ${
                missing > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-ui-700'
              }`}
            >
              {missing > 0
                ? `${missing.toLocaleString()} still to cover`
                : missing < 0
                  ? `${Math.abs(missing).toLocaleString()} more than needed`
                  : 'All covered'}
            </span>
          </div>
          {rows.some(
            (row) => row.share?.paid && Number(values[row.id]) > (row.share.extra ?? 0)
          ) && (
            <p className="mt-1 text-[11px] text-ui-500">
              Anyone already marked sent goes back to not sent until the extra arrives.
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={busy || covered <= 0} className={saveButton}>
              Save
            </button>
            {carry === null ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onChange({ action: 'carry', on: true })}
                className={smallButton}
              >
                Take from {month}
              </button>
            ) : (
              <button type="button" onClick={() => setEditing(false)} className={smallButton}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <>
          <dl className="mt-1.5 space-y-0.5 text-xs text-ui-600 tabular-nums">
            {adding.map((row) => (
              <div key={row.id} className="flex justify-between gap-2">
                <dt>
                  {row.name} adds
                  {row.id !== holder?.id && (row.share?.paid ? ', sent' : ', not sent yet')}
                </dt>
                <dd className="font-semibold text-ui-800">{row.share?.extra?.toLocaleString()}</dd>
              </div>
            ))}
            {missing > 0 && (
              <div className="flex justify-between gap-2">
                <dt>{carry ? `Taken from ${month}` : 'Not made up yet'}</dt>
                <dd className="font-semibold text-ui-800">{missing.toLocaleString()}</dd>
              </div>
            )}
          </dl>
          {canEdit && (
            <div className="mt-1 -mb-1 flex gap-4 text-xs font-semibold">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setValues(
                    Object.fromEntries(adding.map((row) => [row.id, String(row.share?.extra)]))
                  );
                  setEditing(true);
                }}
                className="py-1 text-emerald-700 dark:text-emerald-300"
              >
                {adding.length > 0 ? 'Change amounts' : 'Share it out instead'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setValues({});
                  onChange({ action: 'carry', on: false });
                }}
                className="py-1 text-ui-600"
              >
                Undo
              </button>
            </div>
          )}
        </>
      )}
      {isOld && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-ui-100 px-3 py-2 text-xs text-ui-600">
          <span>
            {lastName} changed since:{' '}
            {`${Math.abs(lastMonth.left).toLocaleString()} ${lastMonth.left < 0 ? 'short' : 'left'}`}
          </span>
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChange({ action: 'carry', on: true })}
              className="shrink-0 py-1 font-semibold underline underline-offset-2 disabled:opacity-50"
            >
              Update
            </button>
          )}
        </div>
      )}
      {lastMonth !== null && lastMonth.not_sent > 0 && (
        <p className="mt-1 text-[11px] text-ui-500">
          {lastMonth.not_sent.toLocaleString()} was not marked sent in {lastName}.
        </p>
      )}
    </section>
  );
}

const toText = (amount: number | null) => (amount ? String(amount) : '');

function Estimate({
  estimate,
  money,
  month,
  carriedFrom,
  canEdit,
  busy,
  onChange,
}: HomeCollectionProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const total = estimate ?? money.contributed;
  const isEmpty = total === 0;
  const others = Math.max(0, round(total - money.groceries));
  const isOpen = canEdit && (editing || isEmpty);

  return (
    <section aria-label="Estimated budget" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">
          {isEmpty ? `Set up ${month}` : 'Estimated budget'}
        </h2>
        {!isEmpty && (
          <span className="text-2xl font-extrabold text-ui-900 tabular-nums">
            {total.toLocaleString()}
          </span>
        )}
      </div>
      {isEmpty ? (
        <p className="text-xs text-ui-500">Nothing is set yet.</p>
      ) : (
        <>
          <div className="mt-1.5 flex gap-0.5 h-2 rounded-full bg-ui-100 overflow-hidden">
            <div
              className="bg-emerald-500"
              style={{ width: `${Math.min(100, (money.groceries / total) * 100)}%` }}
            />
            <div className="bg-violet-500" style={{ width: `${(others / total) * 100}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-ui-600 tabular-nums">
            {[
              { label: 'Groceries', amount: money.groceries, dot: 'bg-emerald-500' },
              { label: 'Bills and other', amount: others, dot: 'bg-violet-500' },
            ].map(({ label, amount, dot }) => (
              <span key={label} className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${dot}`} />
                {label} <strong className="text-ui-900">{amount.toLocaleString()}</strong>
              </span>
            ))}
          </div>
          {carriedFrom && (
            <p className="mt-1.5 text-[11px] text-ui-500">
              Same as {carriedFrom}. Change anything that is different this month.
            </p>
          )}
        </>
      )}

      {isOpen ? (
        <form
          className="mt-2 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onChange({ action: 'estimate', amount: value })) setEditing(false);
          }}
        >
          <AmountField
            label="Estimated budget"
            value={value}
            onChange={setValue}
            autoFocus={editing}
          />
          <div className="flex gap-2">
            <button type="submit" disabled={busy || (isEmpty && !value)} className={saveButton}>
              Save estimate
            </button>
            {!isEmpty && (
              <button type="button" onClick={() => setEditing(false)} className={smallButton}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        canEdit && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setValue(toText(total));
              setEditing(true);
            }}
            className="mt-1.5 -mb-1 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
          >
            {estimate === null ? 'Set estimate' : 'Change estimate'}
          </button>
        )
      )}
    </section>
  );
}

/** What each person contributes, keeps for groceries and sends on. */
function Contributions({
  people,
  estimate,
  shares,
  gives,
  money,
  holder,
  lastMonth,
  formatMonth,
  canEdit,
  busy,
  onChange,
}: HomeCollectionProps) {
  /** The row being changed, or 'new'. */
  const [form, setForm] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [keep, setKeep] = useState('');

  const isPerson = (id: string) => people.some((person) => person.id === id);
  const rows = [
    ...people
      .map((person) => {
        const share = shares.find((other) => other.id === person.id);
        return {
          id: person.id,
          name: person.name,
          color: person.color as PersonColor | null,
          amount: share?.amount ?? 0,
          keep: gives[person.id] ?? 0,
          extra: share?.extra ?? 0,
          paid: share?.paid ?? false,
          active: person.active,
        };
      })
      // Someone turned off still shows in a month they were part of.
      .filter((row) => row.active || row.amount > 0 || row.keep > 0 || row.extra > 0),
    // Shares that aren't a person, such as a family, get the colours nobody has yet.
    ...shares
      .filter((share) => !isPerson(share.id))
      .map((share, index) => ({
        ...share,
        keep: 0,
        extra: share.extra ?? 0,
        active: true,
        color:
          (Object.keys(NAME_PILLS) as PersonColor[]).filter(
            (color) => !people.some((person) => person.color === color)
          )[index] ?? null,
      })),
  ];
  const gap = estimate === null ? 0 : round(estimate - money.contributed);

  const openForm = (row: (typeof rows)[number] | null) => {
    setForm(row?.id ?? 'new');
    setName(row?.name ?? '');
    setAmount(toText(row?.amount ?? 0));
    setKeep(toText(row?.keep ?? 0));
  };
  const save = async (body: Record<string, unknown>) => {
    if (await onChange(body)) setForm(null);
  };

  /** Someone who isn't in the app has no groceries to keep money for. */
  const editForm = (id: string | null) => {
    const isMember = id !== null && isPerson(id);
    const extra = rows.find((row) => row.id === id)?.extra ?? 0;
    const sends = round(Number(amount) - Number(keep) + extra);
    const isHolder = id !== null && id === holder?.id;
    const hadLeft = id === null ? undefined : lastMonth?.groceries[id];
    return (
      <form
        className="pt-1 pb-2 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          save(
            isMember
              ? { action: 'member', id, amount, keep }
              : { action: 'share', ...(id ? { id } : {}), name, amount }
          );
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          {!isMember && (
            <label className={`min-w-0 ${labelClass}`}>
              Name
              <input
                type="text"
                maxLength={30}
                autoComplete="off"
                autoFocus={!id}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`mt-1 ${fieldClass}`}
              />
            </label>
          )}
          <AmountField
            label="Contributes"
            value={amount}
            onChange={setAmount}
            autoFocus={id !== null}
          />
          {isMember && <AmountField label="Keeps for groceries" value={keep} onChange={setKeep} />}
        </div>
        {isMember && sends !== 0 && (
          <p className="text-xs text-ui-600">
            {sends < 0
              ? 'Gets from the bills and other money'
              : isHolder
                ? 'For bills and other'
                : `Sends to ${holder?.name ?? 'Home'}`}{' '}
            <strong className="text-sm text-ui-900 tabular-nums">
              {Math.abs(sends).toLocaleString()}
            </strong>
          </p>
        )}
        {lastMonth && hadLeft !== undefined && hadLeft !== 0 && (
          <p className="text-[11px] text-ui-500">
            {hadLeft > 0
              ? `Had ${hadLeft.toLocaleString()} of the grocery money left`
              : `Went ${Math.abs(hadLeft).toLocaleString()} over on groceries`}{' '}
            in {formatMonth(lastMonth.month).split(' ')[0]}.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !name.trim()} className={saveButton}>
            Save
          </button>
          {id !== null && rows.some((row) => row.id === id && (row.amount > 0 || row.keep > 0)) && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                save(
                  isMember
                    ? { action: 'member', id, amount: 0, keep: 0 }
                    : { action: 'remove_share', id }
                )
              }
              className={`${smallButton} whitespace-nowrap`}
            >
              {isMember ? 'Not this month' : 'Remove'}
            </button>
          )}
          <button type="button" onClick={() => setForm(null)} className={smallButton}>
            Cancel
          </button>
        </div>
      </form>
    );
  };

  return (
    <section aria-label="Contributions" className={cardClass}>
      <div className="px-4 py-3 flex items-baseline justify-between gap-2 border-b border-ui-100">
        <h2 className="text-sm font-bold text-ui-700">Contributions</h2>
        {(money.contributed > 0 || estimate !== null) && (
          <span
            className={`text-xs text-right tabular-nums ${
              gap > 0 ? 'font-semibold text-rose-700 dark:text-rose-300' : 'text-ui-600'
            }`}
          >
            {gap > 0
              ? `${gap.toLocaleString()} not covered yet`
              : gap < 0
                ? `${Math.abs(gap).toLocaleString()} more than estimated`
                : `${money.contributed.toLocaleString()} covered`}
          </span>
        )}
      </div>
      <ul className="px-4 divide-y divide-ui-100">
        {rows.map((row) => {
          const sends = round(row.amount - row.keep + row.extra);
          const isSet = row.amount > 0 || row.keep > 0 || row.extra > 0;
          const isHolder = row.id === holder?.id;
          const pill = (
            <span
              className={`min-w-0 truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
                row.color ? NAME_PILLS[row.color] : 'bg-ui-100 text-ui-700'
              }`}
            >
              {row.name}
            </span>
          );
          const figures = [
            { label: 'Contributes', value: row.amount },
            { label: 'Keeps for groceries', value: row.keep },
            // Until anyone contributes there is nothing to split.
            ...(money.contributed + money.extra > 0
              ? [
                  {
                    label:
                      sends < 0
                        ? 'Gets from the rest'
                        : isHolder
                          ? 'Bills and other'
                          : `Sends to ${holder?.name ?? 'Home'}`,
                    value: Math.abs(sends),
                  },
                ]
              : []),
          ];
          const details = (
            <>
              <span className="h-8 pr-28 flex items-center">{pill}</span>
              {isSet && (
                <span className="mt-1 grid grid-cols-[1fr_1.4fr_1.2fr] gap-2">
                  {figures.map(({ label, value }) => (
                    <span key={label} className="min-w-0">
                      <span className="block text-[11px] text-ui-500">{label}</span>
                      <span className="block text-sm font-bold text-ui-900 tabular-nums">
                        {value.toLocaleString()}
                      </span>
                    </span>
                  ))}
                </span>
              )}
              {row.extra > 0 && (
                <span className="mt-0.5 block text-[11px] text-ui-500 tabular-nums">
                  With {row.extra.toLocaleString()} extra to make up the month before
                </span>
              )}
            </>
          );
          return (
            <li key={row.id} className="py-2.5">
              <div className="relative">
                {canEdit ? (
                  <button
                    type="button"
                    aria-label={`Change ${row.name}'s contribution`}
                    aria-expanded={form === row.id}
                    disabled={busy}
                    onClick={() => (form === row.id ? setForm(null) : openForm(row))}
                    className="block w-full min-h-8 text-left"
                  >
                    {details}
                  </button>
                ) : (
                  <div className="min-h-8">{details}</div>
                )}
                <span className="absolute right-0 top-0 flex items-center gap-2">
                  {!isSet ? (
                    <span
                      className={`text-xs text-ui-500 ${canEdit ? 'pointer-events-none leading-8' : ''}`}
                    >
                      Not this month
                    </span>
                  ) : (
                    sends > 0 &&
                    !isHolder &&
                    (canEdit ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={row.paid}
                        aria-label={`${row.name} sent`}
                        title={row.paid ? 'Undo' : undefined}
                        disabled={busy}
                        onClick={() => onChange({ action: 'paid', id: row.id, paid: !row.paid })}
                        className={`${pillButton} ${row.paid ? doneClass : 'bg-emerald-600 text-white'}`}
                      >
                        {row.paid && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        {row.paid ? 'Sent' : 'Mark sent'}
                      </button>
                    ) : (
                      <span
                        className={`text-xs font-semibold ${
                          row.paid ? 'text-emerald-700 dark:text-emerald-400' : 'text-ui-500'
                        }`}
                      >
                        {row.paid ? 'Sent' : 'Not sent yet'}
                      </span>
                    ))
                  )}
                  {!isSet && canEdit && (
                    <button
                      type="button"
                      aria-label={`Set ${row.name}'s contribution`}
                      disabled={busy}
                      onClick={() => openForm(row)}
                      className={`${pillButton} bg-ui-100 text-ui-600 hover:text-ui-800`}
                    >
                      Set
                    </button>
                  )}
                </span>
              </div>
              {form === row.id && editForm(row.id)}
            </li>
          );
        })}
      </ul>
      {canEdit && (
        <div className="px-4 pb-3">
          {form === 'new' ? (
            editForm(null)
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => openForm(null)}
                className="py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add someone else
              </button>
              {money.contributed > 0 && (
                <span className="text-[11px] text-ui-500">Tap a name to change it</span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** The money for bills and other things, and what is left of it now. */
function Pot(props: HomeCollectionProps) {
  const { money, billsTotal, holder, carry, formatMonth } = props;
  if (money.contributed + money.extra === 0) return null;
  const short = round(billsTotal - money.forBills);
  const waiting = round(money.toSend - money.sent);
  const lines = [
    { label: 'Sent so far', value: money.sent },
    {
      label: `Short in ${carry ? formatMonth(carry.from).split(' ')[0] : ''}`,
      value: Math.min(0, carry?.amount ?? 0),
    },
    { label: 'Groceries bought without a budget', value: -money.spentFromPot },
    { label: 'Bills paid', value: round(money.inPot - money.forBills + waiting) },
  ].filter(({ value }, index) => index === 0 || value !== 0);
  return (
    <section aria-label="Bills and other money" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">
          {holder ? `With ${holder.name} for bills and other` : 'For bills and other'}
        </h2>
        <span
          className={`text-lg font-extrabold tabular-nums ${
            money.inPot < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ui-900'
          }`}
        >
          {money.inPot.toLocaleString()}
        </span>
      </div>
      <dl className="mt-1.5 space-y-0.5 text-xs text-ui-600 tabular-nums">
        {lines.map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-2">
            <dt>{label}</dt>
            <dd className="font-semibold text-ui-800">{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <Leftover {...props} />
      {money.waiting.length > 0 && (
        <p className="mt-2 text-xs text-ui-600">
          Still to come:{' '}
          {money.waiting
            .map(({ name, amount }) => `${amount.toLocaleString()} from ${name}`)
            .join(', ')}
        </p>
      )}
      {short > 0 && (
        <p className="mt-2 w-fit rounded-md px-2 py-1 bg-rose-100 dark:bg-rose-900/50 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {short.toLocaleString()} short for bills
        </p>
      )}
    </section>
  );
}

/** What the month before left, and whether it counts in this month. */
function Leftover({ carry, lastMonth, formatMonth, canEdit, busy, onChange }: HomeCollectionProps) {
  const amount = carry?.amount ?? lastMonth?.left ?? 0;
  const from = carry?.from ?? lastMonth?.month;
  // Balance is for a month that came up short.
  if (!from || amount < 0 || (!carry && amount === 0)) return null;
  const month = formatMonth(from).split(' ')[0];
  // An entry added or money sent late changes how that month came out.
  const isOld = carry !== null && lastMonth !== null && lastMonth.left !== carry.amount;
  return (
    <div
      role="group"
      aria-label={`From ${month}`}
      className="mt-2 rounded-lg bg-ui-100 px-3 py-2 text-xs text-ui-600"
    >
      <div className="flex items-center justify-between gap-2">
        <span>
          Left from {month}{' '}
          <strong className="text-sm tabular-nums text-ui-900">{amount.toLocaleString()}</strong>
        </span>
        {canEdit ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={carry !== null}
            aria-label={`Add what ${month} left`}
            title={carry ? 'Undo' : undefined}
            disabled={busy}
            onClick={() => onChange({ action: 'carry', on: carry === null })}
            className={`${pillButton} ${carry ? doneClass : 'bg-emerald-600 text-white'}`}
          >
            {carry && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
            {carry ? 'Added' : 'Add'}
          </button>
        ) : (
          <span className="font-semibold">{carry ? 'Added' : 'Not counted'}</span>
        )}
      </div>
      {isOld && (
        <div className="mt-1 flex items-center justify-between gap-2">
          <span>
            {month} changed since:{' '}
            {`${Math.abs(lastMonth.left).toLocaleString()} ${lastMonth.left < 0 ? 'short' : 'left'}`}
          </span>
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChange({ action: 'carry', on: true })}
              className="shrink-0 py-1 font-semibold underline underline-offset-2 disabled:opacity-50"
            >
              Update
            </button>
          )}
        </div>
      )}
      {lastMonth !== null && lastMonth.not_sent > 0 && (
        <p className="mt-1 text-[11px]">
          Without {lastMonth.not_sent.toLocaleString()} not marked sent in {month}.
        </p>
      )}
    </div>
  );
}
