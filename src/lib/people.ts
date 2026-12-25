import { createHash, randomBytes, randomInt, scryptSync } from 'crypto';
import type { EnvKey, PersonColor, Role } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

// One homekart_settings row per person. With no rows, personal sign-ins are off
// and the household passcode and Adam's PIN work as they always have.
export const PERSON_PREFIX = 'person:';

export interface Person {
  id: EnvKey;
  name: string;
  color: PersonColor;
  role: Role;
  /** Off means they can look but not change anything. */
  canRecord: boolean;
  /** Off means they can't sign in. Their entries are kept. */
  active: boolean;
  /** People who may open and change this person's list. */
  sharedWith: EnvKey[];
  salt: string;
  codeHash: string;
  /** Signed in with a starter code, so they must choose their own before anything else. */
  mustChange?: boolean;
  shortcutHash?: string;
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

export function newCode(code: string): { salt: string; codeHash: string } {
  const salt = randomBytes(16).toString('hex');
  return { salt, codeHash: hashCode(code, salt) };
}

/** A one-time code for someone new, or who forgot theirs. Avoids look-alike letters. */
export function starterCode(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join('');
}

/** What is wrong with a new sign-in code, or null. */
export function codeProblem(code: string): string | null {
  if (code.length < 6 || code.length > 64) return 'Codes need at least 6 letters or digits.';
  if (/^(.)\1*$/.test(code) || '01234567890'.includes(code) || '9876543210'.includes(code)) {
    return 'That code is too easy to guess.';
  }
  return null;
}

/** A Shortcut key names its owner, so it can only ever add to their list. */
export function newShortcutKey(id: EnvKey): { key: string; shortcutHash: string } {
  const key = `hk_${id}_${randomBytes(24).toString('hex')}`;
  return { key, shortcutHash: hashKey(key) };
}

export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function canOpen(person: Person, envKey: EnvKey, people: Person[]): boolean {
  if (person.id === envKey) return true;
  return people.find((other) => other.id === envKey)?.sharedWith.includes(person.id) ?? false;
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
  if (envKey === 'mine') return 'Adam';
  return envKey === 'spouse' ? 'Amee' : envKey;
}
