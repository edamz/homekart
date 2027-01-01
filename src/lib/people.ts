import { createHash, randomBytes, randomInt, scryptSync } from 'crypto';
import { inHome } from '@/lib/home-rules';
import {
  roleIn,
  type AppTheme,
  type BillsAccess,
  type BudgetRole,
  type BudgetRoles,
  type EnvKey,
  type PersonColor,
  type Role,
} from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

// One homekart_settings row per person. With no rows, personal sign-ins are off
// and the household passcode and Adam's PIN work as they always have.
export const PERSON_PREFIX = 'person:';

/** An extra list with its own entries, To Buy and monthly amount. */
export interface SeparateBudget extends BudgetRoles {
  id: EnvKey;
  name: string;
  color: PersonColor;
  sharedWith: EnvKey[];
  /** Bill Pay was turned off. The bills are kept. */
  billsOff?: boolean;
  /** What members and those who only look may do with its bills, when that was changed. */
  bills?: Record<EnvKey, BillsAccess>;
  /** The list of who recorded what was turned off. */
  everyonesOff?: boolean;
  /** Put away by its owner. Its entries are kept. */
  removed?: boolean;
  /** Names it had before, so older backups can still be restored. */
  pastNames?: string[];
}

export interface Person {
  id: EnvKey;
  name: string;
  /** Names they had before. They can still sign in with them, and older backups use them. */
  pastNames?: string[];
  color: PersonColor;
  /** The colours they chose for the app. Without one it is their own colour. */
  theme?: AppTheme;
  /** The colours they chose for each budget, which nobody else sees. */
  themes?: Record<string, AppTheme>;
  /** In the home budget. An admin also looks after the app. */
  role: Role;
  /** What an admin was before, to go back to. */
  roleBefore?: Role;
  /** Off means they can look at the home budget but not change anything in it. */
  canRecord: boolean;
  /** Off means they can't sign in. Their entries are kept. */
  active: boolean;
  /** People who may open and change this person's list. */
  sharedWith: EnvKey[];
  /**
   * Beta: may make separate budgets and short-term ones. Turning it off keeps the
   * separate budgets they have, and hides the short-term ones.
   */
  betaBudgets?: boolean;
  budgets?: SeparateBudget[];
  /** Set by an admin. Admins can always do everything. */
  bills?: BillsAccess;
  salt: string;
  codeHash: string;
  /** Missing for a longer code from before 4-digit PINs, which still works. */
  hasPin?: boolean;
  /** Has a starter PIN, so they must choose their own before anything else. */
  mustChange?: boolean;
  shortcutHash?: string;
  /** Links that add to one budget from a Shortcut, as hashes, by budget. */
  budgetKeys?: Record<string, string>;
  /** Fingerprint or Face ID sign-ins. Only the public half is here; the phone keeps the rest. */
  passkeys?: Array<{ id: string; publicKey: string; counter: number }>;
  added: string;
}

export async function readPeople(): Promise<Person[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .like('key', `${PERSON_PREFIX}%`);
  // Never treat a failed lookup as "personal sign-ins are off".
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((row) => JSON.parse(row.value) as Person)
    .sort((a, b) => a.added.localeCompare(b.added));
}

export function hashCode(code: string, salt: string): string {
  return scryptSync(code.normalize('NFKC'), salt, 32).toString('hex');
}

export function newCode(code: string): { salt: string; codeHash: string; hasPin: true } {
  const salt = randomBytes(16).toString('hex');
  return { salt, codeHash: hashCode(code, salt), hasPin: true };
}

const isWeakPin = (pin: string) =>
  /^(\d)\1*$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);

/** A one-time PIN for someone new, or who forgot theirs. */
export function starterCode(): string {
  for (;;) {
    const pin = String(randomInt(10000)).padStart(4, '0');
    if (!isWeakPin(pin)) return pin;
  }
}

/** What is wrong with a new PIN, or null. */
export function codeProblem(pin: string): string | null {
  if (!/^\d{4}$/.test(pin)) return 'A PIN is 4 digits.';
  return isWeakPin(pin) ? 'That PIN is too easy to guess. Avoid ones like 1234 or 1111.' : null;
}

/** A Shortcut key names its owner, so it can only ever add to their list. */
export function newShortcutKey(id: EnvKey): { key: string; shortcutHash: string } {
  const key = `hk_${id}_${randomBytes(24).toString('hex')}`;
  return { key, shortcutHash: hashKey(key) };
}

/** Like a Shortcut key, for one budget only. */
export function newBudgetKey(id: EnvKey): { key: string; hash: string } {
  const key = `hb_${id}_${randomBytes(24).toString('hex')}`;
  return { key, hash: hashKey(key) };
}

export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function canOpen(person: Person, envKey: EnvKey, people: Person[]): boolean {
  if (person.id === envKey) return true;
  const budget = findBudget(envKey, people);
  if (budget) {
    return (
      !budget.removed && (budget.owner.id === person.id || budget.sharedWith.includes(person.id))
    );
  }
  return people.find((other) => other.id === envKey)?.sharedWith.includes(person.id) ?? false;
}

export const isAdmin = (person: { role: Role }) => person.role === 'admin';

/** What someone may do in a list, or null when they can't open it. */
export function budgetRole(person: Person, envKey: EnvKey, people: Person[]): BudgetRole | null {
  if (!canOpen(person, envKey, people)) return null;
  const budget = findBudget(envKey, people);
  if (budget) {
    return roleIn({ ...budget, owner: budget.owner.id }, { id: person.id, admin: isAdmin(person) });
  }
  // Their own spending is part of the home budget when they are in it.
  if (person.id === envKey && !inHome(person)) return 'manager';
  if (!person.canRecord) return 'viewer';
  return person.id === envKey && person.role !== 'member' ? 'manager' : 'member';
}

/** Whose a list is: its owner, or everyone in a separate budget. */
export function peopleOf(envKey: EnvKey, people: Person[]): EnvKey[] {
  const budget = findBudget(envKey, people);
  if (!budget) return [envKey];
  return budget.removed ? [] : [budget.owner.id, ...budget.sharedWith];
}

export function findBudget(
  envKey: EnvKey,
  people: Person[]
): (SeparateBudget & { owner: Person }) | null {
  for (const owner of people) {
    const budget = owner.budgets?.find((other) => other.id === envKey);
    if (budget) return { ...budget, owner };
  }
  return null;
}

/** Every list in use, separate budgets included. */
export function activeLists(people: Person[]): EnvKey[] {
  return people
    .filter((person) => person.active)
    .flatMap((person) => [
      person.id,
      ...(person.budgets ?? []).filter((budget) => !budget.removed).map((budget) => budget.id),
    ]);
}

/** Changes one person, unless someone else changed them at the same moment. */
export async function updatePerson(
  id: EnvKey,
  change: (person: Person) => Person
): Promise<Person | null> {
  const supabase = getSupabaseAdmin();
  const key = PERSON_PREFIX + id;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await supabase
      .from('homekart_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const next = change(JSON.parse(data.value));
    const { data: updated, error: updateError } = await supabase
      .from('homekart_settings')
      .update({ value: JSON.stringify(next), updated_at: new Date().toISOString() })
      .eq('key', key)
      .eq('value', data.value)
      .select('key');
    if (updateError) throw new Error(updateError.message);
    if ((updated ?? []).length > 0) return next;
  }
  throw new Error('The person kept changing');
}

/** Name to show for a list, with or without personal sign-ins. */
export function listName(envKey: EnvKey, people: Person[]): string {
  const person = people.find((other) => other.id === envKey);
  if (person) return person.name;
  const budget = findBudget(envKey, people);
  if (budget) return budget.name;
  if (envKey === 'mine') return 'Adam';
  return envKey === 'spouse' ? 'Amee' : envKey;
}

/**
 * Names a list can have in a backup file, the current one first. Two people can
 * each have a budget called Holiday, so budgets are written as "Adam / Holiday".
 */
export function backupNames(envKey: EnvKey, people: Person[]): string[] {
  const budget = findBudget(envKey, people);
  if (budget) {
    return allNames(budget.owner).flatMap((owner) =>
      allNames(budget).map((name) => `${owner} / ${name}`)
    );
  }
  const person = people.find((other) => other.id === envKey);
  return person ? allNames(person) : [listName(envKey, people)];
}

/** What someone or a budget is called, then what they were called before. */
export const allNames = ({ name, pastNames = [] }: { name: string; pastNames?: string[] }) => [
  name,
  ...pastNames,
];

/** For a new name: what it was called before, with the name it had until now. */
export const pastNamesAfter = (named: { name: string; pastNames?: string[] }, next: string) =>
  [...new Set(allNames(named))].filter((other) => other !== next);

/** Who or which budget a backup file means, by any name it has had. */
export function idsByName(people: Person[]): Map<string, EnvKey> {
  const ids = people.flatMap((person) => [
    person.id,
    ...(person.budgets ?? []).map((budget) => budget.id),
  ]);
  const called = ids.map((id) => ({ id, names: backupNames(id, people) }));
  return new Map([
    ...called.flatMap(({ id, names }) => names.map((name) => [name, id] as const)),
    // A name in use now wins over one from before.
    ...called.map(({ id, names }) => [names[0], id] as const),
  ]);
}
