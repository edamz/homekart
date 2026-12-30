import { figure } from '@/lib/money';
import { isIconId } from '@/lib/bill-icons';
import type { Person } from '@/lib/people';
import type { Bill, Carry, HomeShare, SettleHow } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

// Collection, budgets and bills in the backup file, one row for each stored
// month or budget. The Items cell says it in words, and the ID cell holds the
// exact data to restore. Sign-ins and PINs are never included.
export const HOME_BACKUP_LIST = '(Home budget)';

const PLAN = 'home:plan:';
const BILLS = 'home:bills:';
const BUDGET = ':monthly_budget';
const MONTH_KEY = /^home:(?:plan|bills):\d{4}-(?:0[1-9]|1[0-2])$/;
const BUDGET_KEY = /^([a-z0-9]{1,32}):monthly_budget$/;
const MAX_AMOUNT = 1e9;

interface Row {
  key: string;
  value: string;
  updated_at?: string | null;
}

interface Plan {
  estimate?: number;
  shares: HomeShare[];
  gives: Record<string, number>;
  carry?: Carry;
}

/** Every list that can have an amount of its own, with its name. */
function namesById(people: Person[]): Record<string, string> {
  if (people.length === 0) return { mine: 'Adam', spouse: 'Amee' };
  return Object.fromEntries(
    people.flatMap((person) => [
      [person.id, person.name],
      ...(person.budgets ?? []).map((budget) => [budget.id, `${person.name} / ${budget.name}`]),
    ])
  );
}

async function readRows(names: Record<string, string>): Promise<Row[]> {
  const table = () => getSupabaseAdmin().from('homekart_settings').select('key, value, updated_at');
  const results = await Promise.all([
    table().like('key', `${PLAN}%`),
    table().like('key', `${BILLS}%`),
    table().in(
      'key',
      Object.keys(names).map((id) => id + BUDGET)
    ),
  ]);
  return results
    .flatMap(({ data, error }) => {
      if (error) throw new Error(error.message);
      return (data ?? []) as Row[];
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

const SETTLED: Record<SettleHow, string> = {
  pay: 'paid back',
  forward: 'forwarded',
  short: 'made up',
};

function describe(key: string, value: unknown, names: Record<string, string>): string {
  if (key.startsWith(PLAN)) {
    const { estimate, shares, gives, carry } = value as Plan;
    const paying = shares.map(
      ({ name, amount, paid, extra }) =>
        `${name} ${figure(amount)}${extra ? ` and ${figure(Math.abs(extra))} ${extra > 0 ? 'extra' : 'forwarded'}` : ''}${paid ? ' (paid)' : ''}`
    );
    const spending = Object.entries(gives).map(
      ([id, amount]) => `${names[id] ?? 'Someone removed'} ${figure(amount)}`
    );
    const expected = estimate === undefined ? '' : `Home budget: ${figure(estimate)}. `;
    return `${expected}Collected: ${paying.join('; ') || 'nothing'}. Budgets: ${spending.join('; ') || 'none'}${
      carry ? `. ${carry.from} settled, ${SETTLED[carry.how]}: ${figure(carry.left)}` : ''
    }`;
  }
  if (key.startsWith(BILLS)) {
    const bills = (value as { bills: Bill[] }).bills.map(({ name, amount, paid }) =>
      paid
        ? `${name} ${figure(paid.amount)} (paid by ${paid.by} on ${paid.on})`
        : `${name}${amount === null ? '' : ` ${figure(amount)}`} (not paid)`
    );
    return `Bills: ${bills.join('; ') || 'none'}`;
  }
  return `Own budget: ${names[key.slice(0, -BUDGET.length)]} ${figure(Number(value) || 0)}`;
}

/** The rows for the backup file, in its column order. */
export async function homeBackupRows(people: Person[]): Promise<unknown[][]> {
  const names = namesById(people);
  return (await readRows(names)).map(({ key, value, updated_at }) => {
    const data: unknown = JSON.parse(value);
    const month = MONTH_KEY.test(key) ? key.slice(-7) : '';
    return [
      HOME_BACKUP_LIST,
      month,
      null,
      describe(key, data, names),
      null,
      updated_at,
      null,
      // Someone added again after a loss has a new id, so their name finds them.
      JSON.stringify({ key, value: data, names }),
    ];
  });
}

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= MAX_AMOUNT;
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isSigned = (value: unknown): value is number =>
  typeof value === 'number' && isAmount(Math.abs(value));

function parseCarry(carry: unknown, idNow: (id: string) => string): Carry | null {
  if (!isObject(carry) || !isText(carry.from, 7) || !isSigned(carry.amount)) return null;
  const { from, amount, left, how, back, moves } = carry;
  if (how !== 'pay' && how !== 'forward' && how !== 'short') return null;
  if (!isSigned(left) || !isObject(back) || !Array.isArray(moves)) return null;
  const parts: Record<string, number> = {};
  for (const [id, part] of Object.entries(back)) {
    if (!isAmount(part)) return null;
    parts[idNow(id)] = part;
  }
  const settled: Carry = { from, amount, how, left, back: parts, moves: [] };
  for (const move of moves) {
    if (!isObject(move) || !isText(move.id, 64) || !isText(move.name, 60)) return null;
    if (!isSigned(move.amount)) return null;
    const { name, amount: moved, done } = move;
    settled.moves.push({ id: idNow(move.id), name, amount: moved, done: done === true });
  }
  return settled;
}

function parsePlan(value: unknown, idNow: (id: string) => string): Plan | null {
  if (!isObject(value) || !Array.isArray(value.shares) || !isObject(value.gives)) return null;
  const shares: HomeShare[] = [];
  for (const share of value.shares) {
    if (!isObject(share) || !isText(share.id, 64) || !isText(share.name, 60)) return null;
    if (!isAmount(share.amount)) return null;
    const { name, amount, extra } = share;
    if (extra !== undefined && !isSigned(extra)) return null;
    shares.push({
      id: idNow(share.id),
      name,
      amount,
      paid: share.paid === true,
      ...(extra ? { extra } : {}),
    });
  }
  const gives: Record<string, number> = {};
  for (const [id, amount] of Object.entries(value.gives)) {
    if (!isAmount(amount)) return null;
    gives[idNow(id)] = amount;
  }
  const { carry, estimate } = value;
  if (estimate !== undefined && !isAmount(estimate)) return null;
  const plan = { ...(estimate === undefined ? {} : { estimate }), shares, gives };
  if (carry === undefined) return plan;
  const settled = parseCarry(carry, idNow);
  return settled && { ...plan, carry: settled };
}

function parseBills(value: unknown): { bills: Bill[] } | null {
  if (!isObject(value) || !Array.isArray(value.bills)) return null;
  const bills: Bill[] = [];
  for (const bill of value.bills) {
    if (!isObject(bill) || !isText(bill.id, 64) || !isText(bill.name, 60)) return null;
    const { id, name, amount, due_day, paid } = bill;
    if (amount !== null && !isAmount(amount)) return null;
    if (
      due_day !== null &&
      !(Number.isInteger(due_day) && Number(due_day) >= 1 && Number(due_day) <= 31)
    ) {
      return null;
    }
    let payment: Bill['paid'] = null;
    if (isObject(paid)) {
      if (!isAmount(paid.amount) || !isText(paid.by, 60) || !isText(paid.on, 10)) return null;
      payment = { amount: paid.amount, by: paid.by, on: paid.on };
    }
    bills.push({
      id,
      name,
      amount,
      due_day: due_day as number | null,
      ...(typeof bill.occasional === 'boolean' ? { occasional: bill.occasional } : {}),
      ...(isIconId(bill.icon) ? { icon: bill.icon } : {}),
      ...(bill.once === true ? { once: true } : {}),
      paid: payment,
    });
  }
  return { bills };
}

/** Reads one row of a backup file, or null if it is damaged. */
function parseRow(cell: string, idsByName: Map<string, string>, known: Set<string>): Row | null {
  try {
    const { key, value, names } = JSON.parse(cell);
    if (typeof key !== 'string') return null;
    const idNow = (id: string) =>
      known.has(id) ? id : (idsByName.get(String(names?.[id] ?? '')) ?? id);
    const budgetOf = BUDGET_KEY.exec(key)?.[1];
    if (budgetOf) {
      // Nobody has that list any more, so there is nothing to restore it to.
      const id = idNow(budgetOf);
      const amount = Number(value);
      return known.has(id) && isAmount(amount) ? { key: id + BUDGET, value: String(amount) } : null;
    }
    if (!MONTH_KEY.test(key)) return null;
    const parsed = key.startsWith(PLAN) ? parsePlan(value, idNow) : parseBills(value);
    return parsed && { key, value: JSON.stringify(parsed) };
  } catch {
    return null;
  }
}

/**
 * Adds back months and budgets that are in the file but no longer stored.
 * Anything stored now is left as it is.
 */
export async function restoreHome(
  cells: string[][],
  people: Person[],
  confirm: boolean
): Promise<{ missing: number; unreadable: number }> {
  const names = namesById(people);
  const idsByName = new Map(Object.entries(names).map(([id, name]) => [name, id]));
  const rows = cells.map((row) => parseRow(row[7] ?? '', idsByName, new Set(Object.keys(names))));
  const readable = rows.filter((row) => row !== null);
  const stored = new Set((await readRows(names)).map((row) => row.key));
  const missing = readable.filter((row) => !stored.has(row.key));

  if (confirm && missing.length > 0) {
    const updated_at = new Date().toISOString();
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .upsert(
        missing.map(({ key, value }) => ({ key, value, updated_at })),
        { onConflict: 'key', ignoreDuplicates: true }
      );
    if (error) throw new Error(error.message);
  }
  return { missing: missing.length, unreadable: rows.length - readable.length };
}
