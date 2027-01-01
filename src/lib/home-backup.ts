import { figure } from '@/lib/money';
import { BUDGET_BILLS, budgetBillsAccess } from '@/lib/bills';
import { isIconId } from '@/lib/bill-icons';
import { billsWithNames, planWithNames } from '@/lib/names-now';
import { idsByName } from '@/lib/people';
import type { Person } from '@/lib/people';
import type { Bill, Carry, EnvKey, HomeShare, SettleHow } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

// Collection, budgets and bills in the backup file, one row for each stored
// month or budget. The Items cell says it in words, and the ID cell holds the
// exact data to restore. Sign-ins and PINs are never included.
export const HOME_BACKUP_LIST = '(Home budget)';

const PLAN = 'home:plan:';
const BILLS = 'home:bills:';
const BUDGET = ':monthly_budget';
const MONTH_KEY = /^home:(?:plan|bills):\d{4}-(?:0[1-9]|1[0-2])$/;
/** The bills of a separate budget in a month. */
const BUDGET_BILLS_KEY = /^budget-bills:([a-z0-9]{1,32}):(\d{4}-(?:0[1-9]|1[0-2]))$/;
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

/** What goes in a file: the home budget, and the bills of these separate budgets. */
interface BackupScope {
  home: boolean;
  budgets: EnvKey[];
}

/**
 * Everything for the scheduled backup. An admin's own file has the home budget, and
 * the file of a separate budget has its bills, which stay private to its people.
 */
export function backupScope(
  envKey: EnvKey | null,
  person: Person | null,
  people: Person[]
): BackupScope {
  if (envKey === null) {
    return {
      home: true,
      budgets: people.flatMap(({ budgets }) => (budgets ?? []).map(({ id }) => id)),
    };
  }
  const mayHaveBills =
    person !== null && budgetBillsAccess(person, envKey, people) !== 'none' ? [envKey] : [];
  return { home: person?.role === 'admin' && person.id === envKey, budgets: mayHaveBills };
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

/** Rows for the home budget, everyone's own budgets, and the bills of `budgets`. */
async function readRows(names: Record<string, string>, scope: BackupScope): Promise<Row[]> {
  const table = () => getSupabaseAdmin().from('homekart_settings').select('key, value, updated_at');
  const results = await Promise.all([
    ...(scope.home
      ? [
          table().like('key', `${PLAN}%`),
          table().like('key', `${BILLS}%`),
          table().in(
            'key',
            Object.keys(names).map((id) => id + BUDGET)
          ),
        ]
      : []),
    ...scope.budgets.map((id) => table().like('key', `${BUDGET_BILLS}${id}:%`)),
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
  if (key.startsWith(BILLS) || key.startsWith(BUDGET_BILLS)) {
    const bills = (value as { bills: Bill[] }).bills.map(({ name, amount, paid }) =>
      paid
        ? `${name} ${figure(paid.amount)} (paid by ${paid.by} on ${paid.on})`
        : `${name}${amount === null ? '' : ` ${figure(amount)}`} (not paid)`
    );
    const budget = BUDGET_BILLS_KEY.exec(key)?.[1];
    return `${budget ? `${names[budget] ?? 'Someone removed'} bills` : 'Bills'}: ${bills.join('; ') || 'none'}`;
  }
  return `Own budget: ${names[key.slice(0, -BUDGET.length)]} ${figure(Number(value) || 0)}`;
}

/** The rows for the backup file, in its column order. */
export async function homeBackupRows(people: Person[], scope: BackupScope): Promise<unknown[][]> {
  const names = namesById(people);
  return (await readRows(names, scope)).map(({ key, value, updated_at }) => {
    const stored = JSON.parse(value);
    const data: unknown = key.startsWith(PLAN)
      ? planWithNames(stored, people)
      : key.startsWith(BILLS) || key.startsWith(BUDGET_BILLS)
        ? billsWithNames(stored, people)
        : stored;
    const month = MONTH_KEY.test(key) || BUDGET_BILLS_KEY.test(key) ? key.slice(-7) : '';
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
      const { amount: sum, by, on, entry } = paid;
      payment = { amount: sum, by, on, ...(isText(entry, 64) ? { entry } : {}) };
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
function parseRow(cell: string, idsInFile: Map<string, string>, known: Set<string>): Row | null {
  try {
    const { key, value, names } = JSON.parse(cell);
    if (typeof key !== 'string') return null;
    const idNow = (id: string) =>
      known.has(id) ? id : (idsInFile.get(String(names?.[id] ?? '')) ?? id);
    const budgetOf = BUDGET_KEY.exec(key)?.[1];
    if (budgetOf) {
      // Nobody has that list any more, so there is nothing to restore it to.
      const id = idNow(budgetOf);
      const amount = Number(value);
      return known.has(id) && isAmount(amount) ? { key: id + BUDGET, value: String(amount) } : null;
    }
    const [, billsOf, month] = BUDGET_BILLS_KEY.exec(key) ?? [];
    if (billsOf) {
      const id = idNow(billsOf);
      const bills = parseBills(value);
      return bills && known.has(id)
        ? { key: `${BUDGET_BILLS}${id}:${month}`, value: JSON.stringify(bills) }
        : null;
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
  scope: BackupScope,
  confirm: boolean
): Promise<{ in_file: number; missing: number; unreadable: number }> {
  const names = namesById(people);
  const idsInFile =
    people.length > 0
      ? idsByName(people)
      : new Map(Object.entries(names).map(([id, name]) => [name, id]));
  const known = new Set(Object.keys(names));
  // A file can hold more than this person may put back, which is then left alone.
  const rows = cells.flatMap((row) => {
    const parsed = parseRow(row[7] ?? '', idsInFile, known);
    const billsOf = BUDGET_BILLS_KEY.exec(parsed?.key ?? '')?.[1];
    if (billsOf) return scope.budgets.includes(billsOf) ? [parsed] : [];
    return scope.home && !(row[7] ?? '').includes(BUDGET_BILLS) ? [parsed] : [];
  });
  const readable = rows.filter((row) => row !== null);
  const stored = new Set((await readRows(names, scope)).map((row) => row.key));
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
  return {
    in_file: rows.length,
    missing: missing.length,
    unreadable: rows.length - readable.length,
  };
}
