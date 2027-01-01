import { isIconId } from '@/lib/bill-icons';
import { round } from '@/lib/money';
import { billCost, isOverdue, isToPay } from '@/lib/bill-dates';
import { findHolder, homeMoney, settle, type HomeMoney } from '@/lib/home-money';
import type {
  Bill,
  Carry,
  EnvKey,
  HomeData,
  HomeShare,
  LastMonth,
  PaidMonth,
  PersonColor,
  Role,
  SettleHow,
  YearData,
} from '@/lib/people-types';

// How the home budget works, without where it is stored. The app uses it with
// the database, and practice mode with made-up figures kept on the phone.

const MAX_SHARES = 20;
const MAX_BILLS = 50;
const MAX_AMOUNT = 1e9;

/** Someone in the home budget. */
export interface HomeMember {
  id: EnvKey;
  name: string;
  color: PersonColor;
  role: Role;
  active: boolean;
  /** In practice mode, someone who can look but not change anything. */
  looksOnly?: boolean;
}

export const inHome = (person: { role: Role }) => person.role !== 'separate';

// Things that repeat each month have one homekart_settings row for each month
// they were changed in. Months in between use the latest one before them, so
// past months keep what they had.
export interface StoredMonth<T> {
  month: string;
  value: T;
}

/** The stored month that applies to a month, if any. */
export function monthFor<T>(stored: StoredMonth<T>[], month: string): StoredMonth<T> | null {
  return stored.filter((other) => other.month <= month).at(-1) ?? null;
}

export interface HomePlan {
  /** What the month is expected to cost. */
  estimate?: number;
  shares: HomeShare[];
  /** What each person keeps for groceries that month. */
  gives: Record<EnvKey, number>;
  /** Only for that month. A new month starts without it. */
  carry?: Carry;
}

/** A new month repeats the one before until it is changed, with nothing sent yet. */
const nextPlan = ({ estimate, shares, gives }: HomePlan): HomePlan => ({
  ...(estimate === undefined ? {} : { estimate }),
  shares: shares.map(({ extra: _, ...share }) => ({ ...share, paid: false })),
  gives,
});

/** The plan for a month. */
export function resolvePlan(
  plans: StoredMonth<HomePlan>[],
  month: string,
  /** The first month of the home budget. */
  start: string,
  people: HomeMember[],
  ownBudgets: Record<EnvKey, number>
): HomePlan & { from: string | null } {
  const plan = monthFor(plans, month);
  if (plan?.month === month) return { ...plan.value, from: month };
  if (plan) return { ...nextPlan(plan.value), from: plan.month };
  const home = people.filter((person) => inHome(person) && person.active);
  return {
    shares: home.map(({ id, name }) => ({ id, name, amount: 0, paid: false })),
    // Before the home budget, each person's own amount. From then on it starts blank.
    gives: month < start ? Object.fromEntries(home.map(({ id }) => [id, ownBudgets[id] ?? 0])) : {},
    from: null,
  };
}

export interface BillsMonth {
  bills: Bill[];
}

export function resolveBills(stored: StoredMonth<BillsMonth>[], month: string): Bill[] {
  const found = monthFor(stored, month);
  if (!found) return [];
  if (found.month === month) return found.value.bills;
  // A new month starts unpaid, without any one-time bills.
  return found.value.bills.filter((bill) => !bill.once).map((bill) => ({ ...bill, paid: null }));
}

export function monthBefore(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
}

export function monthAfter(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
}

const PAST_PAYMENTS = 12;

/** A month's bills, those still unpaid from the month before, and earlier payments by bill id. */
export function billsFor(
  stored: StoredMonth<BillsMonth>[],
  month: string,
  /** The first month of the home budget. */
  start: string
): { bills: Bill[]; unpaidBefore: string[]; past: Record<string, PaidMonth[]> } {
  const past: Record<string, PaidMonth[]> = {};
  // Paying a bill always stores that month, so these hold every payment.
  // Those from trying it out before the start don't count.
  for (const earlier of stored.filter((other) => other.month >= start && other.month < month)) {
    for (const { id, paid } of earlier.value.bills) {
      if (!paid) continue;
      const payments = [...(past[id] ?? []), { month: earlier.month, amount: paid.amount }];
      past[id] = payments.slice(-PAST_PAYMENTS);
    }
  }
  return {
    bills: resolveBills(stored, month).sort(
      (a, b) =>
        // By due day, then those without one, then those that come every few months.
        Number(a.occasional ?? false) - Number(b.occasional ?? false) ||
        (a.due_day ?? 99) - (b.due_day ?? 99) ||
        a.name.localeCompare(b.name)
    ),
    unpaidBefore: resolveBills(stored, monthBefore(month))
      .filter((bill) => isToPay(bill) && monthBefore(month) >= start)
      .map((bill) => bill.name),
    past,
  };
}

export const totalPaid = (bills: Bill[]) =>
  round(bills.reduce((sum, bill) => sum + (bill.paid?.amount ?? 0), 0));

export interface MonthResult extends HomeMoney {
  /** False when the home budget wasn't set up that month. */
  planned: boolean;
  estimate: number;
  holder: string | null;
  bills: number;
  people: Array<{ id: EnvKey; name: string; spent: number; budget: number }>;
  shares: HomeShare[];
}

export function monthResult(
  plan: HomePlan & { from: string | null },
  bills: Bill[],
  spent: Record<EnvKey, number>,
  home: HomeMember[]
): MonthResult {
  const billsPaid = totalPaid(bills);
  const holder = findHolder(home);
  const money = homeMoney({
    shares: plan.shares,
    gives: plan.gives,
    carry: plan.carry ?? null,
    holder: holder?.id ?? null,
    spent,
    billsPaid,
  });
  return {
    ...money,
    planned: plan.from !== null,
    estimate: plan.estimate ?? money.contributed,
    holder: holder?.name ?? null,
    bills: billsPaid,
    shares: plan.shares,
    people: home.map(({ id, name }) => ({
      id,
      name,
      spent: spent[id] ?? 0,
      budget: plan.gives[id] ?? 0,
    })),
  };
}

/** Adds the grocery money people didn't use, less what they paid from their own pocket. */
export function settledWith(pot: number, { people }: Pick<MonthResult, 'people'>) {
  const groceries: Record<EnvKey, number> = Object.fromEntries(
    people
      .filter(({ budget }) => budget > 0)
      .map(({ id, budget, spent }) => [id, round(budget - spent)])
  );
  return {
    groceries,
    left: round(Object.values(groceries).reduce((sum, amount) => sum + amount, pot)),
  };
}

/** What there is to settle from a month, or null when there is nothing to go by. */
export function lastMonthFrom(
  month: string,
  /** It isn't over, so only a shortfall counts yet. */
  soFar: boolean,
  result: MonthResult
): LastMonth | null {
  if (!result.planned || (result.sent <= 0 && result.toSend > 0)) return null;
  if (result.contributed <= 0) return null;
  const notSent = round(result.toSend - result.sent);
  // What is still to be sent can arrive before the month is over.
  const pot = soFar ? round(result.inPot + notSent) : result.inPot;
  const { groceries, left } = settledWith(pot, result);
  if (soFar && left >= 0) return null;
  return {
    month,
    pot,
    groceries,
    left,
    so_far: soFar,
    not_sent: soFar ? 0 : notSent,
    contributed: result.shares
      .filter((share) => share.amount > 0)
      .map(({ id, name, amount }) => ({ id, name, amount })),
  };
}

/** Adds up the months of a year, by month, person and bill. */
export function yearTotals(
  months: Array<{
    month: string;
    plan: HomePlan;
    bills: Bill[];
    /** Groceries by person. */
    spent: Record<EnvKey, number>;
  }>,
  people: HomeMember[]
): Pick<YearData, 'months' | 'people' | 'bills'> {
  const members = people.filter(inHome);
  const totals = new Map<string, YearData['people'][number]>(
    members.map(({ id, name, color }) => [id, { id, name, color, contributed: 0, groceries: 0 }])
  );
  const billTotals = new Map<string, { name: string; amount: number }>();
  for (const { plan, bills, spent } of months) {
    for (const { id, name, amount, extra } of plan.shares) {
      const old = totals.get(id) ?? { id, name, color: null, contributed: 0, groceries: 0 };
      // Money forwarded was contributed the month before.
      const contributed = round(old.contributed + amount + Math.max(0, extra ?? 0));
      totals.set(id, { ...old, contributed });
    }
    for (const { id } of members) {
      const old = totals.get(id);
      if (old) totals.set(id, { ...old, groceries: round(old.groceries + (spent[id] ?? 0)) });
    }
    for (const { id, name, paid } of bills) {
      if (!paid) continue;
      billTotals.set(id, { name, amount: round((billTotals.get(id)?.amount ?? 0) + paid.amount) });
    }
  }
  return {
    months: months.map(({ month, plan, bills, spent }) => ({
      month,
      estimate: plan.estimate ?? round(plan.shares.reduce((sum, share) => sum + share.amount, 0)),
      spent: round(Object.values(spent).reduce((sum, amount) => sum + amount, totalPaid(bills))),
      bills: totalPaid(bills),
    })),
    people: [...totals.values()],
    bills: [...billTotals.values()].sort((a, b) => b.amount - a.amount),
  };
}

/** Everything the Home dashboard shows for a month. */
export function homeData({
  month,
  start,
  today,
  people,
  spent,
  plan,
  bills,
  last,
}: {
  month: string;
  /** The first month of the home budget. */
  start: string;
  today: string;
  people: HomeMember[];
  spent: Map<EnvKey, { total: number; count: number }>;
  plan: HomePlan & { from: string | null };
  bills: Bill[];
  last: LastMonth | null;
}): HomeData {
  return {
    month,
    people: people
      .map((person) => ({
        id: person.id,
        name: person.name,
        color: person.color,
        active: person.active,
        total: round(spent.get(person.id)?.total ?? 0),
        count: spent.get(person.id)?.count ?? 0,
        budget: plan.gives[person.id] ?? 0,
      }))
      // Someone turned off still counts in months they spent in.
      .filter((person) => person.active || person.count > 0),
    // Set for a month before the home budget began.
    starts: month < start ? start : null,
    estimate: plan.estimate ?? null,
    shares: plan.shares,
    // Whose budgets count too, even once they are turned off.
    gives: plan.gives,
    // The month these amounts are from, or null before the first ones.
    plan_from: plan.from,
    holder: findHolder(people)?.id ?? null,
    carry: plan.carry ?? null,
    last_month: last,
    // Totals only. Which bills they are needs its own permission.
    bills: {
      total: round(bills.reduce((sum, bill) => sum + billCost(bill), 0)),
      paid: totalPaid(bills),
      count: bills.length,
      overdue: bills.filter((bill) => isOverdue(month, bill, today)).length,
    },
  };
}

/** 0 for an empty box, or null if it isn't a usable amount. */
function parseAmount(raw: unknown): number | null {
  const amount = Number(raw ?? 0);
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT ? round(amount) : null;
}

type Body = Record<string, any>;

/** How a request settles the month before, or null when it is about something else. */
export function settleHow({ action, how }: Body): SettleHow | null {
  if (action === 'balance') return 'short';
  return action === 'settle' && (how === 'pay' || how === 'forward') ? how : null;
}

/** Sets up a month in one go: its budget, and what each person gives and keeps. */
function setupChange(
  body: Body,
  people: HomeMember[],
  estimate: number
): { error: string; status?: number } | { change: (plan: HomePlan) => HomePlan | string } {
  if (estimate === 0) return { error: 'Enter the monthly budget.' };
  const members = Array.isArray(body.members) ? body.members : [];
  const shares = new Map<EnvKey, HomeShare>();
  const gives: Record<EnvKey, number> = {};
  for (const row of members) {
    const member = people.find((person) => person.id === row?.id && inHome(person));
    if (!member) return { error: 'That person is not in the home budget.', status: 404 };
    const amount = parseAmount(row.amount);
    const keep = parseAmount(row.keep);
    if (amount === null || keep === null) return { error: 'Enter a valid amount.' };
    shares.set(member.id, { id: member.id, name: member.name, amount, paid: false });
    gives[member.id] = keep;
  }
  if (![...shares.values()].some(({ amount }) => amount > 0)) {
    return { error: 'Enter what at least one person gives.' };
  }
  return {
    change: (plan) => {
      if (plan.estimate !== undefined || plan.shares.some((share) => share.amount > 0)) {
        return 'Someone has already set up this month.';
      }
      const listed = plan.shares.map((share) => shares.get(share.id) ?? share);
      const added = [...shares.values()].filter(
        (share) => !plan.shares.some((other) => other.id === share.id)
      );
      return {
        ...plan,
        estimate,
        shares: [...listed, ...added],
        gives: { ...plan.gives, ...gives },
      };
    },
  };
}

/** Checks a change to a month's plan, and gives what to do with the plan. */
export function homeChange(
  body: Body,
  people: HomeMember[],
  /** The month before, needed to settle it. */
  last: LastMonth | null,
  newId: string
): { error: string; status?: number } | { change: (plan: HomePlan) => HomePlan | string } {
  const { action, id } = body;
  const name = String(body.name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 30);
  const amount = parseAmount(body.amount);
  if (amount === null) return { error: 'Enter a valid amount.' };
  const member = people.find((person) => person.id === id && inHome(person));
  const keep = parseAmount(body.keep);
  if (action === 'member' && keep === null) return { error: 'Enter a valid amount to keep.' };
  if ((action === 'give' || action === 'member') && !member) {
    return { error: 'That person is not in the home budget.', status: 404 };
  }
  // A month is settled as paid back, forwarded or short.
  const how = settleHow(body);
  const extras: Record<string, number> = {};
  if (action === 'balance') {
    for (const [key, raw] of Object.entries(body.extras ?? {})) {
      const extra = parseAmount(raw);
      if (extra === null) return { error: 'Enter a valid amount.' };
      extras[key] = extra;
    }
  }
  if (how && !last) return { error: 'There is nothing to settle from the month before.' };
  if (how && last && last.left < 0 !== (how === 'short')) {
    return { error: 'The month before has changed. Check it again.' };
  }
  if (action === 'setup') return setupChange(body, people, amount);
  const change = (plan: HomePlan): HomePlan | string => {
    if (body.action === 'estimate') return { ...plan, estimate: amount > 0 ? amount : undefined };
    if (body.action === 'member' && member) {
      const old = plan.shares.find((share) => share.id === id);
      const share = {
        id: member.id,
        name: member.name,
        amount,
        paid: (old?.paid ?? false) && amount + (old?.extra ?? 0) > (keep ?? 0),
        ...(old?.extra ? { extra: old.extra } : {}),
      };
      return {
        ...plan,
        shares: old
          ? plan.shares.map((other) => (other.id === id ? share : other))
          : [...plan.shares, share],
        gives: { ...plan.gives, [member.id]: keep ?? 0 },
      };
    }
    if (body.action === 'give') return { ...plan, gives: { ...plan.gives, [id]: amount } };

    if (action === 'unsettle') {
      // Nobody sends more or less any more. Left out of what is stored when undefined.
      return {
        ...plan,
        carry: undefined,
        shares: plan.shares.map((share) => ({
          ...share,
          extra: undefined,
          // What was marked sent is no longer the right amount.
          paid: share.paid && !share.extra,
        })),
      };
    }
    if (action === 'moved') {
      const { carry } = plan;
      if (!carry?.moves.some((move) => move.id === id)) return 'That was changed. Check it again.';
      const moves = carry.moves.map((move) =>
        move.id === id ? { ...move, done: body.done === true } : move
      );
      return { ...plan, carry: { ...carry, moves } };
    }
    if (how && last) {
      const home = people.filter(inHome);
      const carry = settle(last, how, home, findHolder(home)?.id ?? null, plan.carry);
      const extraFor = (key: string) =>
        (how === 'short' ? extras[key] : how === 'forward' ? -(carry.back[key] ?? 0) : 0) ||
        undefined;
      const added = [...last.contributed, ...home]
        .filter(({ id: key }, index, all) => all.findIndex((other) => other.id === key) === index)
        .filter(({ id: key }) => extraFor(key) && !plan.shares.some((share) => share.id === key))
        .map(({ id: key, name: who }) => ({ id: key, name: who, amount: 0, paid: false }));
      return {
        ...plan,
        carry,
        shares: [...plan.shares, ...added].map((share: HomeShare) => {
          const extra = extraFor(share.id);
          // What was marked sent is no longer the right amount.
          return { ...share, extra, paid: share.paid && extra === share.extra };
        }),
      };
    }

    const current = plan.shares.find((share) => share.id === id);
    if (body.action === 'share') {
      if (!name) return 'Enter who pays.';
      const sameName = (share: { id: string; name: string }) =>
        share.id !== id && share.name.toLowerCase() === name.toLowerCase();
      if (plan.shares.some(sameName)) return 'There is already a share with that name.';
      if (id === undefined) {
        if (plan.shares.length >= MAX_SHARES) return 'That is as many shares as Home can hold.';
        return { ...plan, shares: [...plan.shares, { id: newId, name, amount, paid: false }] };
      }
    }
    if (body.action === 'remove_share') {
      if (current?.extra) {
        return `${current.name} still has money from the month before in this one. Undo settling it first.`;
      }
      const { [id]: _, ...gives } = plan.gives;
      return { ...plan, gives, shares: plan.shares.filter((share) => share.id !== id) };
    }
    if (!current) return 'That share was removed.';
    if (body.action !== 'share' && body.action !== 'paid') return 'Nothing to change.';
    const next =
      body.action === 'share'
        ? { ...current, name, amount, paid: current.paid && amount + (current.extra ?? 0) > 0 }
        : { ...current, paid: body.paid === true && current.amount + (current.extra ?? 0) > 0 };
    return { ...plan, shares: plan.shares.map((share) => (share.id === id ? next : share)) };
  };
  return { change };
}

const isEmpty = (raw: unknown) => raw === undefined || raw === null || raw === '';

/** An amount above 0, or null. */
function parseBillAmount(raw: unknown): number | null {
  const amount = round(Number(raw));
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

/** Checks a change to a month's bills, and gives what to do with them. */
export function billChange(
  body: Body,
  /** Who is paying. */
  who: string,
  today: string,
  newId: string,
  /** The item a payment is, in a separate budget. */
  entry?: string
): { error: string } | { change: (bills: Bill[]) => Bill[] | string } {
  const { action, id } = body;
  const amount = parseBillAmount(body.amount);
  if (action === 'pay' && amount === null) return { error: 'Enter the amount paid.' };
  const name = String(body.name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40);
  // Both may be left empty, for bills that change each month.
  const occasional = body.occasional === true;
  const due_day = occasional || isEmpty(body.due_day) ? null : Number(body.due_day);
  if (action === 'save') {
    if (!name) return { error: 'Enter a name for the bill.' };
    if (amount === null && !isEmpty(body.amount)) {
      return { error: 'Enter an amount above 0, or leave it empty.' };
    }
    if (due_day !== null && !(Number.isInteger(due_day) && due_day >= 1 && due_day <= 31)) {
      return { error: 'Choose a due day from 1 to 31, or leave it empty.' };
    }
  }

  const change = (bills: Bill[]): Bill[] | string => {
    if (action === 'save') {
      const details = {
        name,
        amount,
        due_day,
        occasional,
        // Left as it was by an app opened before there were icons.
        ...(body.icon === undefined ? {} : { icon: isIconId(body.icon) ? body.icon : undefined }),
      };
      const sameName = bills.some(
        (bill) => bill.id !== id && bill.name.toLowerCase() === name.toLowerCase()
      );
      if (sameName) return 'There is already a bill with that name.';
      if (id === undefined) {
        if (bills.length >= MAX_BILLS) return 'That is as many bills as a budget can hold.';
        return [...bills, { id: newId, ...details, paid: null }];
      }
      if (!bills.some((bill) => bill.id === id)) return 'That bill was removed.';
      return bills.map((bill) => (bill.id === id ? { ...bill, ...details } : bill));
    }

    const bill = bills.find((other) => other.id === id);
    if (!bill) return 'That bill was removed.';
    if (action === 'remove') return bills.filter((other) => other.id !== id);
    if (action === 'pay' && bill.paid) return `${bill.paid.by} already paid this.`;
    const paid =
      action === 'pay'
        ? { amount: amount ?? 0, by: who, on: today, ...(entry ? { entry } : {}) }
        : null;
    return bills.map((other) => (other.id === id ? { ...other, paid } : other));
  };
  return { change };
}
