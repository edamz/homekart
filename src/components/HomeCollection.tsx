'use client';

import AmountInput from '@/components/AmountInput';
import { figure, round } from '@/lib/money';
import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Send, X } from 'lucide-react';
import { fieldClass } from '@/components/SignIn';
import PassingNote from '@/components/PassingNote';
import HomeSettle from '@/components/HomeSettle';
import { saidSent, type PartStates } from '@/lib/home-part';
import type { HomeMoney } from '@/lib/home-money';
import { budgetPacing } from '@/lib/pacing';
import { usePassingNote } from '@/lib/use-passing-note';
import type { Carry, EnvKey, HomeShare, LastMonth, PersonColor } from '@/lib/people-types';
import { NAME_PILLS } from '@/lib/themes';
import { formatTripDate } from '@/lib/trip-types';

const smallButton =
  'flex-1 py-2 px-3 rounded-xl border border-ui-300 text-xs font-semibold text-ui-700 hover:bg-ui-50 disabled:opacity-50';
const saveButton =
  'flex-1 py-2 px-3 rounded-xl bg-accent disabled:opacity-50 text-accent-ink text-xs font-semibold';
const pillButton =
  'shrink-0 h-8 px-3 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition active:scale-95 disabled:opacity-50';
const doneClass = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300';
/** They say they sent it, so this is the one to tap. */
const confirmClass = 'bg-amber-400 text-amber-950';
/** Can still be marked, such as for cash, but nothing was said to be sent. */
const waitingClass = 'border border-accent-edge text-accent-text';
const cardClass = 'bg-ui-0 rounded-xl border border-ui-200 shadow-sm';
/** Lines the PC's columns up, with room for the button at the end of each row. */
const TABLE = 'grid grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] items-center gap-2 pr-32';
const labelClass = 'block text-xs font-semibold text-ui-600';

/** Side by side once there is room for both, else one below the other. */
export const PC_COLUMNS = 'grid items-start gap-3 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]';

export type ChangePlan = (body: Record<string, unknown>) => Promise<boolean>;

/** What saves something typed, which is worth saying. */
const SAVES = new Set(['estimate', 'member', 'share']);

type DraftKey = 'estimate' | 'contribution';
type SaveDraft = () => Promise<boolean>;
interface DraftProps {
  /** Hands over how to save what is typed, or null when there is nothing to save. */
  onDraft: (key: DraftKey, save: SaveDraft | null) => void;
}

export interface HomeCollectionProps {
  /** What the home budget is called. */
  homeName: string;
  /** Each person in the home budget. A person's own share has their id. */
  people: Array<{ id: EnvKey; name: string; color: PersonColor; active: boolean }>;
  /** Names of the people in the app who are kept out of the home budget. */
  separate: string[];
  /** The home budget for the month, once that is entered. */
  estimate: number | null;
  shares: HomeShare[];
  /** What each person keeps for groceries. */
  gives: Record<EnvKey, number>;
  money: HomeMoney;
  billsTotal: number;
  billsPaid: number;
  /** How many bills are late. */
  overdue: number;
  /** Everything spent this month, bills included. */
  spent: number;
  monthKey: string;
  /** Who the money for bills is sent to. */
  holder: { id: EnvKey; name: string } | null;
  /** The month shown, such as January. */
  month: string;
  /** Set when these amounts come from an earlier month. */
  carriedFrom: string | null;
  /** The month before, once it is settled. */
  carry: Carry | null;
  /** How the month before came out, when that is known. */
  lastMonth: LastMonth | null;
  formatMonth: (monthKey: string) => string;
  onOpenMonth: (monthKey: string) => void;
  canEdit: boolean;
  busy: boolean;
  onChange: ChangePlan;
  /** Whether each person was sent their part, or null where nothing is ever sent. */
  parts: PartStates | null;
  /** Shown under the budget, across the page. */
  keyFigures: React.ReactNode;
  /** The PC layout, with what there is to do side by side. */
  wide: boolean;
  /** The bills, for those allowed to see them. */
  bills: React.ReactNode;
  /** What each person has spent. */
  children: React.ReactNode;
}

/** The month's budget: how much of it is spent, who contributes, and what is there for bills. */
export default function HomeCollection(given: HomeCollectionProps) {
  const [note, showNote] = usePassingNote();
  const onChange: ChangePlan = async (body) => {
    const saved = await given.onChange(body);
    if (saved && SAVES.has(String(body.action))) showNote('Budget Saved');
    return saved;
  };
  const props = { ...given, onChange };
  const { estimate, money, carriedFrom, canEdit, busy, wide, bills, children } = props;
  /** What is typed in each open form and not saved yet. */
  const drafts = useRef<Partial<Record<DraftKey, SaveDraft>>>({});
  const [unsaved, setUnsaved] = useState<Partial<Record<DraftKey, boolean>>>({});
  const draftProps = {
    onDraft: (key: DraftKey, save: SaveDraft | null) => {
      drafts.current[key] = save ?? undefined;
      setUnsaved((now) => (Boolean(now[key]) === Boolean(save) ? now : { ...now, [key]: !!save }));
    },
  };
  const hasDrafts = Boolean(unsaved.estimate || unsaved.contribution);
  const isSaved = !hasDrafts && !carriedFrom;
  const isEmpty = !hasDrafts && estimate === null && money.contributed === 0;

  /** Saves everything typed. A month copied from an earlier one is kept as its own. */
  const saveAll = async () => {
    const saves = [drafts.current.estimate, drafts.current.contribution];
    for (const save of saves) if (save && !(await save())) return;
    if (!hasDrafts) await onChange({ action: 'estimate', amount: estimate ?? 0 });
  };

  /** Only there while there is something to save. */
  const save = canEdit && !isSaved && !isEmpty && (
    <button
      type="button"
      disabled={busy}
      onClick={saveAll}
      className={`w-full h-11 rounded-xl text-sm font-bold bg-accent text-accent-ink shadow-sm transition active:scale-[0.99] disabled:opacity-50`}
    >
      Save Budget
    </button>
  );
  const sent = Object.values(props.parts ?? {});
  const hasParts = canEdit && !isEmpty && sent.length > 0;
  /** Everyone was told, so there is nothing to do here. */
  const isTold = isSaved && sent.every(({ state }) => state === 'sent');
  const sendParts = hasParts && <SendParts {...props} isSaved={isSaved} />;
  const toSend = !isTold && sendParts;
  /** Said until all the money is in. */
  const told = isTold && !isAllReceived(props) && sendParts;
  const settle = <HomeSettle {...props} />;

  if (wide) {
    return (
      <>
        <Budget {...props} {...draftProps} />
        {isEmpty && props.keyFigures}
        <div className={PC_COLUMNS}>
          <div className="space-y-3">
            <Contributions {...props} {...draftProps}>
              {save}
              {toSend}
              {told}
            </Contributions>
            {children}
          </div>
          <div className="space-y-3">
            {settle}
            {bills}
            <Pot {...props} />
          </div>
        </div>
        <PassingNote text={note} />
      </>
    );
  }
  return (
    <>
      <Budget {...props} {...draftProps} />
      {props.keyFigures}
      {settle}
      <Contributions {...props} {...draftProps} />
      {save}
      {toSend}
      {bills}
      {told}
      <Pot {...props} />
      {children}
      <PassingNote text={note} />
    </>
  );
}

/** Whether everyone who sends money has, and it covers the budget. */
function isAllReceived({ estimate, shares, gives, money, holder }: HomeCollectionProps): boolean {
  const senders = shares.filter(
    (share) =>
      share.id !== holder?.id &&
      round(share.amount - (gives[share.id] ?? 0) + (share.extra ?? 0)) > 0
  );
  return (
    senders.length > 0 &&
    senders.every((share) => share.paid) &&
    (estimate === null || money.contributed >= estimate)
  );
}

/** Tells each person what they contribute, keep and send. */
function SendParts({
  people,
  parts,
  busy,
  onChange,
  isSaved,
}: HomeCollectionProps & { isSaved: boolean }) {
  const all = Object.entries(parts ?? {});
  if (all.length === 0) return null;
  const waiting = all.filter(([, { state }]) => state !== 'sent');
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name ?? '';
  const isFirst = all.every(([, { state }]) => state === 'new');
  const isDone = isSaved && waiting.length === 0;
  return (
    <div>
      <button
        type="button"
        disabled={busy || !isSaved || isDone}
        onClick={() => onChange({ action: 'send_parts' })}
        className={`w-full h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition active:scale-[0.99] ${
          isDone
            ? doneClass
            : 'border border-accent-edge bg-ui-0 text-accent-text disabled:opacity-50'
        }`}
      >
        {isDone ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
        {isDone
          ? 'Everyone Has Their Part'
          : isFirst || !isSaved
            ? 'Send Everyone Their Part'
            : `Send Changes to ${waiting.map(([id]) => nameOf(id)).join(' and ')}`}
      </button>
      <p className="mt-1 text-center text-[11px] text-ui-500">
        {isSaved ? 'Each person sees only their own part.' : 'Save the budget first, then send it.'}
      </p>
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
      <AmountInput
        placeholder="0"
        autoFocus={autoFocus}
        value={value}
        onValue={onChange}
        className={`mt-1 ${fieldClass}`}
      />
    </label>
  );
}

const toText = (amount: number | null) => (amount ? String(amount) : '');

/** The month's budget with what is spent and left of it. */
function Budget({
  homeName,
  estimate,
  money,
  spent,
  billsPaid,
  billsTotal,
  overdue,
  monthKey,
  month,
  carriedFrom,
  canEdit,
  busy,
  onChange,
  onDraft,
  wide,
}: HomeCollectionProps & DraftProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const total = estimate ?? money.contributed;
  const isEmpty = total === 0;
  const others = Math.max(0, round(total - money.groceries));
  const left = round(total - spent);
  const pacing = budgetPacing(monthKey, total, left);
  const spentOther = round(money.spentFromPot + billsPaid);
  const parts = [
    {
      label: 'Groceries',
      amount: money.groceries,
      spent: round(spent - spentOther),
      dot: 'bg-emerald-500',
      track: 'bg-emerald-200 dark:bg-emerald-900',
    },
    {
      label: 'Bills and Other',
      amount: others,
      spent: spentOther,
      dot: 'bg-violet-500',
      track: 'bg-violet-200 dark:bg-violet-900',
    },
  ];
  const isOpen = canEdit && (editing || isEmpty);
  const save = async () => {
    const saved = await onChange({ action: 'estimate', amount: value });
    if (saved) setEditing(false);
    return saved;
  };
  useEffect(() => onDraft('estimate', isOpen && (editing || value) ? save : null));

  const bar = (
    <div className="mt-1.5 flex gap-0.5 h-2.5 rounded-full overflow-hidden">
      {parts
        .filter((part) => part.amount > 0)
        .map((part) => (
          <div
            key={part.label}
            className={part.track}
            style={{ width: `${Math.min(100, (part.amount / total) * 100)}%` }}
          >
            <div
              className={`h-full ${part.spent > part.amount ? 'bg-rose-500' : part.dot}`}
              style={{ width: `${Math.min(100, (part.spent / part.amount) * 100)}%` }}
            />
          </div>
        ))}
    </div>
  );
  const copied = carriedFrom && (
    <p className="mt-1.5 text-[11px] text-ui-500">
      Same as {carriedFrom}. Change anything that is different this month.
    </p>
  );
  const changeButton = canEdit && (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setValue(toText(total));
        setEditing(true);
      }}
      className="py-1 font-semibold text-accent-text"
    >
      {estimate === null ? 'Set Budget' : 'Change Budget'}
    </button>
  );
  const form = (
    <form
      className="mt-2 space-y-2 pc:max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <AmountField label="Monthly Budget" value={value} onChange={setValue} autoFocus={editing} />
      <div className="flex gap-2">
        <button type="submit" disabled={busy || (isEmpty && !value)} className={saveButton}>
          Save Amount
        </button>
        {!isEmpty && (
          <button type="button" onClick={() => setEditing(false)} className={smallButton}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );

  if (wide && !isEmpty) {
    const of = (amount: number) => (amount > 0 ? `of ${figure(amount)}` : 'Not Set Up');
    const figures: Array<{
      label: string;
      value: number;
      dot?: string;
      tone?: string;
      note: React.ReactNode;
    }> = [
      { label: homeName, value: total, note: !isOpen && changeButton },
      { label: 'Spent', value: spent, note: `${Math.round((spent / total) * 100)}% of the budget` },
      {
        label: left < 0 ? 'Over' : 'Left',
        value: Math.abs(left),
        tone:
          left < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400',
        note: pacing,
      },
      { label: 'Received', value: money.sent, note: of(money.toSend) },
      {
        label: 'Groceries',
        value: parts[0].spent,
        dot: parts[0].dot,
        note: of(money.groceries),
      },
      {
        label: 'Bills Paid',
        value: billsPaid,
        dot: parts[1].dot,
        note:
          overdue > 0 ? (
            <span className="font-semibold text-rose-600 dark:text-rose-400">
              {overdue} overdue
            </span>
          ) : (
            of(billsTotal)
          ),
      },
    ];
    return (
      <section aria-label={homeName} className={`p-4 ${cardClass}`}>
        <dl className="grid grid-cols-3 gap-x-4 gap-y-3 xl:grid-cols-6 tabular-nums">
          {figures.map(({ label, value: amount, dot, tone, note }) => (
            <div key={label} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-xs text-ui-500">
                {dot && <span className={`w-2 h-2 rounded-full ${dot}`} />}
                {label}
              </dt>
              <dd className={`text-2xl font-extrabold leading-tight ${tone ?? 'text-ui-900'}`}>
                {figure(amount)}
              </dd>
              {note && <dd className="text-xs text-ui-500">{note}</dd>}
            </div>
          ))}
        </dl>
        <div className="mt-3">{bar}</div>
        {copied}
        {isOpen && form}
      </section>
    );
  }

  return (
    <section aria-label={homeName} className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">{isEmpty ? `Set Up ${month}` : homeName}</h2>
        {!isEmpty && (
          <span className="text-2xl font-extrabold text-ui-900 tabular-nums">{figure(total)}</span>
        )}
      </div>
      {isEmpty ? (
        <p className="text-xs text-ui-500">
          Nothing is set yet.
          {spent > 0 && ` ${figure(spent)} is spent so far.`}
        </p>
      ) : (
        <>
          <div className="mt-0.5 flex items-baseline justify-between gap-2 text-xs text-ui-600 tabular-nums">
            <span>
              Spent <strong className="text-lg font-extrabold text-ui-900">{figure(spent)}</strong>
            </span>
            <span>
              {left < 0 ? 'Over' : 'Left'}{' '}
              <strong
                className={`text-lg font-extrabold ${
                  left < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {figure(Math.abs(left))}
              </strong>
            </span>
          </div>
          {bar}
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-ui-600 tabular-nums">
            {parts.map(({ label, amount, dot }) => (
              <span key={label} className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${dot}`} />
                {label} <strong className="text-ui-900">{figure(amount)}</strong>
              </span>
            ))}
          </div>
          {copied}
        </>
      )}

      {isOpen ? (
        form
      ) : (
        <div className="mt-1.5 -mb-1 flex items-baseline justify-between gap-2 text-xs">
          {changeButton}
          {!isEmpty && pacing && <span className="ml-auto text-ui-500">{pacing}</span>}
        </div>
      )}
    </section>
  );
}

/** What each person contributes, keeps for groceries and sends on. */
function Contributions(props: HomeCollectionProps & DraftProps) {
  const {
    people,
    separate,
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
    onDraft,
    parts,
    wide,
    children,
  } = props;
  /** Opened to look at or change, once there is nothing left to do in it. */
  const [isOpened, setIsOpened] = useState(false);
  /** Who is being changed or added, by id, 'pick' to choose who, or 'new' for someone not in the app. */
  const [form, setForm] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [keep, setKeep] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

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
          listed: share !== undefined,
        };
      })
      // Left out once removed. Someone turned off still shows in a month they were part of.
      .filter(
        (row) => (row.active && row.listed) || row.amount > 0 || row.keep > 0 || row.extra !== 0
      ),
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
  const unlisted = people.filter(
    (person) => person.active && !rows.some((row) => row.id === person.id)
  );
  /** Everyone in the home budget, with why someone can't be added. */
  const choices = people.map((person) => ({
    person,
    state: rows.some((row) => row.id === person.id)
      ? 'Added'
      : person.active
        ? 'add'
        : 'Turned Off',
  }));
  const adding = unlisted.find((person) => person.id === form);
  const gap = estimate === null ? 0 : round(estimate - money.contributed);
  const to = holder?.name ?? 'Home';
  /** Their money was sent: it was marked received, or they said so. */
  const hasSent = (row: { id: string; paid: boolean }) => row.paid || saidSent(parts, row.id);
  const senders = rows.filter(
    (row) => row.id !== holder?.id && round(row.amount - row.keep + row.extra) > 0
  );
  const allSent = senders.length > 0 && senders.every(hasSent);
  /** Sent, for whoever holds the money to say it arrived. */
  const toConfirm = canEdit ? senders.filter((row) => hasSent(row) && !row.paid).length : 0;

  const isFoldable = isAllReceived(props);
  const isOpen = !isFoldable || isOpened || form !== null;

  const openForm = (row: { id: string; name: string; amount?: number; keep?: number } | null) => {
    setConfirmRemove(false);
    setForm(row?.id ?? 'new');
    setName(row?.name ?? '');
    setAmount(toText(row?.amount ?? 0));
    setKeep(toText(row?.keep ?? 0));
  };
  const save = async (body: Record<string, unknown>) => {
    const saved = await onChange(body);
    if (saved) setForm(null);
    return saved;
  };
  const saveForm = () => {
    if (form && isPerson(form)) return save({ action: 'member', id: form, amount, keep });
    return save({ action: 'share', ...(form && form !== 'new' ? { id: form } : {}), name, amount });
  };
  const hasDraft =
    form !== null && form !== 'pick' && (form !== 'new' || Boolean(name.trim() || amount));
  useEffect(() => onDraft('contribution', hasDraft ? saveForm : null));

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
          saveForm();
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
          {isMember && <AmountField label="Keeps for Groceries" value={keep} onChange={setKeep} />}
        </div>
        {isMember && sends !== 0 && (
          <p className="text-xs text-ui-600">
            {sends < 0
              ? 'Gets from the Bills and Other Money'
              : isHolder
                ? 'For Bills and Other'
                : `${rows.some((row) => row.id === id && hasSent(row)) ? 'Sent' : 'Sends'} to ${to}`}{' '}
            <strong className="text-sm text-ui-900 tabular-nums">{figure(Math.abs(sends))}</strong>
          </p>
        )}
        {lastMonth && hadLeft !== undefined && hadLeft !== 0 && (
          <p className="text-[11px] text-ui-500">
            {hadLeft > 0
              ? `Had ${figure(hadLeft)} of the grocery money left`
              : `Went ${figure(Math.abs(hadLeft))} over on groceries`}{' '}
            in {formatMonth(lastMonth.month).split(' ')[0]}.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !name.trim()} className={saveButton}>
            Save
          </button>
          {id !== null && rows.some((row) => row.id === id) && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                confirmRemove ? save({ action: 'remove_share', id }) : setConfirmRemove(true)
              }
              className={`${smallButton} whitespace-nowrap ${
                confirmRemove ? '!border-rose-400 !text-rose-700 dark:!text-rose-300' : ''
              }`}
            >
              {confirmRemove ? 'Yes, Remove' : 'Remove'}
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
    <section id="contributions" aria-label="Contributions" className={cardClass}>
      {isFoldable ? (
        <h2>
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => {
              setForm(null);
              setIsOpened(!isOpen);
            }}
            className={`w-full min-h-12 px-4 flex items-center justify-between gap-2 text-sm font-bold ${
              isOpen ? 'border-b border-ui-100' : ''
            }`}
          >
            <span className="text-ui-700">Contributions</span>
            <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 tabular-nums">
              <Check className="w-4 h-4 shrink-0" strokeWidth={3} />
              All Received {figure(money.sent)}
              <ChevronDown
                className={`w-4 h-4 shrink-0 text-ui-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </button>
        </h2>
      ) : (
        <div className="px-4 py-3 flex items-baseline justify-between gap-2 border-b border-ui-100">
          <h2 className="text-sm font-bold text-ui-700">Contributions</h2>
          {(money.contributed > 0 || estimate !== null) && (
            <span
              className={`text-xs text-right tabular-nums ${
                gap > 0
                  ? 'font-semibold text-rose-700 dark:text-rose-300'
                  : toConfirm > 0
                    ? 'font-semibold text-amber-800 dark:text-amber-300'
                    : 'text-ui-600'
              }`}
            >
              {gap > 0
                ? `${figure(gap)} not covered yet`
                : toConfirm > 0
                  ? `${toConfirm} to confirm`
                  : gap < 0
                    ? `${figure(Math.abs(gap))} more than estimated`
                    : money.sent <= 0
                      ? `${figure(money.contributed)} covered`
                      : money.sent < money.toSend
                        ? `${figure(money.sent)} of ${figure(money.toSend)} received`
                        : `All ${figure(money.sent)} received`}
            </span>
          )}
        </div>
      )}
      {isOpen && (
        <>
          {wide && rows.some((row) => row.amount > 0 || row.keep > 0 || row.extra !== 0) && (
            <div aria-hidden className="px-4 pt-2 text-[11px] text-ui-500">
              <div className={TABLE}>
                <span />
                <span>{allSent ? 'Contributed' : 'Contributes'}</span>
                <span>{allSent ? 'Kept' : 'Keeps'}</span>
                <span>{allSent ? 'Sent' : 'Sends'}</span>
              </div>
            </div>
          )}
          <ul className="px-4 divide-y divide-ui-100">
            {rows.map((row) => {
              const sends = round(row.amount - row.keep + row.extra);
              const isSet = row.amount > 0 || row.keep > 0 || row.extra !== 0;
              const isHolder = row.id === holder?.id;
              const answer = parts?.[row.id]?.answer;
              const sent = !isHolder && sends > 0 && hasSent(row);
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
                { label: sent ? 'Contributed' : 'Contributes', value: row.amount },
                { label: sent ? 'Kept for Groceries' : 'Keeps for Groceries', value: row.keep },
                // Until anyone contributes there is nothing to split.
                ...(money.contributed > 0 || money.extra !== 0
                  ? [
                      {
                        label:
                          sends < 0
                            ? 'Gets from the Rest'
                            : isHolder
                              ? 'Bills and Other'
                              : `${sent ? 'Sent' : 'Sends'} to ${to}`,
                        value: Math.abs(sends),
                      },
                    ]
                  : []),
              ];
              const details = (
                <>
                  {wide && isSet ? (
                    <span className={`h-8 ${TABLE}`}>
                      <span className="flex">{pill}</span>
                      {figures.map(({ label, value }, index) => (
                        <span key={label} className="text-sm font-bold text-ui-900 tabular-nums">
                          <span className="sr-only">{label} </span>
                          {figure(value)}
                          {index === 2 && (sends < 0 || isHolder || (sent && !allSent)) && (
                            <span className="block text-[11px] font-normal leading-none text-ui-500">
                              {sends < 0 ? 'gets' : isHolder ? 'for bills' : 'sent'}
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="h-8 pr-36 pc:pr-52 flex items-center">{pill}</span>
                  )}
                  {isSet && !wide && (
                    <span className="mt-1 grid grid-cols-[1fr_1.4fr_1.2fr] gap-2">
                      {figures.map(({ label, value }) => (
                        <span key={label} className="min-w-0">
                          <span className="block text-[11px] text-ui-500">{label}</span>
                          <span className="block text-sm font-bold text-ui-900 tabular-nums">
                            {figure(value)}
                          </span>
                        </span>
                      ))}
                    </span>
                  )}
                  {answer?.kind === 'sent' && !row.paid && (
                    <span className="mt-1 block text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {row.name} sent {figure(answer.total)} on {formatTripDate(answer.on, false)}
                      {!saidSent(parts, row.id)
                        ? ', before this was changed'
                        : answer.total !== sends && ', with the month before settled'}
                    </span>
                  )}
                  {row.extra !== 0 && (
                    <span className="mt-0.5 block text-[11px] text-ui-500 tabular-nums">
                      {row.extra > 0
                        ? `With ${figure(row.extra)} extra to make up the month before`
                        : `After ${figure(Math.abs(row.extra))} forwarded from the month before`}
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
                    <span className="pointer-events-none absolute right-0 top-0 flex items-center gap-2 [&>button]:pointer-events-auto">
                      {!isSet ? (
                        <span className={`text-xs text-ui-500 ${canEdit ? 'leading-8' : ''}`}>
                          Not This Month
                        </span>
                      ) : (
                        sends > 0 &&
                        !isHolder &&
                        (canEdit ? (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={row.paid}
                            aria-label={`Received from ${row.name}`}
                            title={row.paid ? 'Undo' : undefined}
                            disabled={busy}
                            onClick={() =>
                              onChange({ action: 'paid', id: row.id, paid: !row.paid })
                            }
                            className={`${pillButton} ${row.paid ? doneClass : sent ? confirmClass : waitingClass}`}
                          >
                            {row.paid && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                            {row.paid ? 'Received' : sent ? 'Confirm Received' : 'Mark Received'}
                          </button>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              row.paid ? 'text-emerald-700 dark:text-emerald-400' : 'text-ui-500'
                            }`}
                          >
                            {row.paid ? 'Received' : 'Not Received Yet'}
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
                      {!isSet && canEdit && (
                        <button
                          type="button"
                          aria-label={`Remove ${row.name}`}
                          disabled={busy}
                          onClick={() => save({ action: 'remove_share', id: row.id })}
                          className="-mr-2 h-8 w-8 flex items-center justify-center rounded-full text-ui-500 hover:text-ui-800 disabled:opacity-50"
                        >
                          <X className="w-4 h-4" />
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
              {form === 'pick' ? (
                <div className="pt-1 pb-1" role="group" aria-label="Add Contributors">
                  <p className="text-xs font-semibold text-ui-700">People in the App</p>
                  <ul className="mt-1 divide-y divide-ui-100">
                    {choices.map(({ person, state }) => {
                      const pill = (
                        <span
                          className={`min-w-0 truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${NAME_PILLS[person.color]}`}
                        >
                          {person.name}
                        </span>
                      );
                      return (
                        <li key={person.id}>
                          {state === 'add' ? (
                            <button
                              type="button"
                              aria-label={`Add ${person.name}`}
                              onClick={() => openForm(person)}
                              className="w-full min-h-11 flex items-center justify-between gap-2"
                            >
                              {pill}
                              <span className="shrink-0 flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                <Plus className="w-3.5 h-3.5" />
                                Add
                              </span>
                            </button>
                          ) : (
                            <span className="min-h-11 flex items-center justify-between gap-2">
                              {pill}
                              <span className="shrink-0 text-xs text-ui-500">{state}</span>
                            </span>
                          )}
                        </li>
                      );
                    })}
                    {separate.map((name) => (
                      <li key={name} className="min-h-11 flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold bg-ui-100 text-ui-700">
                          {name}
                        </span>
                        <span className="shrink-0 text-xs text-ui-500">Not in This Budget</span>
                      </li>
                    ))}
                  </ul>
                  {separate.length > 0 && (
                    <p className="mb-2 text-[11px] text-ui-500">
                      To add someone, close this and tap Add or Remove People.
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openForm(null)}
                      className={`${smallButton} whitespace-nowrap`}
                    >
                      Not in the App
                    </button>
                    <button type="button" onClick={() => setForm(null)} className={smallButton}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : form === 'new' ? (
                <>
                  <p className="pb-1 text-xs font-semibold text-ui-700">
                    Contributor Not in the App
                  </p>
                  {editForm(null)}
                </>
              ) : adding ? (
                <>
                  <p className="pb-1 text-xs font-semibold text-ui-700">Add {adding.name}</p>
                  {editForm(adding.id)}
                </>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setForm('pick')}
                    className="py-1 text-xs font-semibold text-accent-text flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Contributors
                  </button>
                  {money.contributed > 0 && (
                    <span className="text-[11px] text-ui-500">Tap a name to change it</span>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {wide && (
        <div className="px-4 pb-4 grid grid-cols-2 items-start gap-2.5 empty:hidden [&>*:only-child]:col-span-2">
          {children}
        </div>
      )}
    </section>
  );
}

/** The money for bills and other things, and what is left of it now. */
function Pot(props: HomeCollectionProps) {
  const { money, billsTotal, holder, carry, formatMonth, wide } = props;
  if (money.contributed === 0 && money.extra === 0) return null;
  const short = round(billsTotal - money.forBills);
  const waiting = round(money.toSend - money.sent);
  const lines = [
    { label: 'Received So Far', value: money.sent },
    {
      label: `${(carry?.amount ?? 0) < 0 ? 'Short in' : 'Forwarded from'} ${
        carry ? formatMonth(carry.from).split(' ')[0] : ''
      }`,
      value: carry?.amount ?? 0,
    },
    { label: 'Groceries Bought Without a Budget', value: -money.spentFromPot },
    { label: 'Bills Paid', value: round(money.inPot - money.forBills + waiting) },
  ].filter(({ value }, index) => index === 0 || value !== 0);
  return (
    <section aria-label="Bills and Other Money" className={`p-4 ${cardClass}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">
          {holder ? `With ${holder.name} for Bills and Other` : 'For Bills and Other'}
        </h2>
        <span
          className={`text-lg font-extrabold tabular-nums ${
            money.inPot < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ui-900'
          }`}
        >
          {figure(money.inPot)}
        </span>
      </div>
      <dl className="mt-1.5 space-y-0.5 text-xs text-ui-600 tabular-nums">
        {lines.map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-2">
            <dt>{label}</dt>
            <dd className="font-semibold text-ui-800">{figure(value)}</dd>
          </div>
        ))}
      </dl>
      {carry && carry.moves.some((move) => !move.done) && (
        <p className="mt-1.5 text-[11px] text-ui-500">
          Counts {formatMonth(carry.from).split(' ')[0]} as settled, with some of it still to mark
          done above.
        </p>
      )}
      {money.waiting.length > 0 && (
        <p className="mt-2 text-xs text-ui-600">
          Still to come:{' '}
          {money.waiting.map(({ name, amount }) => `${figure(amount)} from ${name}`).join(', ')}
        </p>
      )}
      {wide && short <= 0 && billsTotal > 0 && (
        <p className="mt-2 text-xs text-ui-600">
          After every bill: <strong className="text-ui-900">{figure(-short)}</strong>
        </p>
      )}
      {short > 0 && (
        <p className="mt-2 w-fit rounded-md px-2 py-1 bg-rose-100 dark:bg-rose-900/50 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {figure(short)} short for bills
        </p>
      )}
    </section>
  );
}
