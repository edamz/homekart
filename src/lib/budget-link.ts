import { figure } from '@/lib/money';
import { alertIfNearBudget } from '@/lib/budget';
import { capitalizeItems } from '@/lib/item-name';
import { canOpen, findBudget, hashKey, readPeople, type Person } from '@/lib/people';
import { notifyHomeEntries } from '@/lib/push';
import {
  getMaldivesDateKey,
  getMaldivesMonthKey,
  getSupabaseAdmin,
  parseSmartLine,
} from '@/lib/supabase';
import { TRIP_TYPE_INFO, TRIP_TYPES, type Trip, type TripType } from '@/lib/trip-types';
import { addItem, isId, readAmount, readTrip } from '@/lib/trips';

// A link for an iPhone Shortcut that adds to one budget, for one person.

const LINK_KEY = /^hb_([a-z0-9]+)_[0-9a-f]+$/;
const MAX_ITEMS = 200;

export const isBudgetKey = (key: string | null): key is string => LINK_KEY.test(key ?? '');

/** A separate or short-term budget this person may add to, or null. */
export async function findOwnBudget(
  person: Person,
  people: Person[],
  id: unknown
): Promise<{ name: string; trip: Trip | null } | null> {
  if (typeof id !== 'string') return null;
  const budget = findBudget(id, people);
  if (budget) return canOpen(person, id, people) ? { name: budget.name, trip: null } : null;
  const trip = isId(id) ? await readTrip(id) : null;
  return trip?.members.includes(person.id) ? { name: trip.name, trip } : null;
}

/** Other words for a type, besides its name. */
const TYPE_WORDS: Record<string, TripType> = {
  ...Object.fromEntries(TRIP_TYPES.map((type) => [type, type])),
  accommodation: 'room',
  accomodation: 'room',
  gift: 'gifts',
};

/** Reads "Dinner 420 food". Without a type at the end it is Misc. */
export function parseTripLine(
  line: string
): { items: string; amount: number; type: TripType } | null {
  const text = line.trim();
  const [, before, word] = /^(.*?)[\s,]*([a-z]+)\.?$/i.exec(text) ?? [];
  const type = word ? TYPE_WORDS[word.toLowerCase()] : undefined;
  const parsed = (type && parseSmartLine(before)) || parseSmartLine(text);
  if (!parsed) return null;
  return { ...parsed, type: type ?? TYPE_WORDS[parsed.items.toLowerCase()] ?? 'misc' };
}

/**
 * The entry as it was typed. It comes last in the link and Shortcuts doesn't
 * escape an "&", so everything after it belongs to the entry.
 */
export function readLinkEntry(url: string): string {
  const raw = /[?&]entry=([^#]*)/.exec(url)?.[1] ?? '';
  const [first, ...others] = raw.split('&');
  // The server puts a "=" after each of the other pieces.
  const text = [first, ...others.map((piece) => piece.replace(/=$/, ''))]
    .join('&')
    .replace(/\+/g, ' ');
  try {
    return decodeURIComponent(text).replace(/\s+/g, ' ');
  } catch {
    return text;
  }
}

/** Adds an entry and says so, or what is wrong, in words the Shortcut can show. */
export async function addByLink(
  key: string,
  entry: string,
  /** Runs once the answer is sent. */
  later: (work: () => Promise<void>) => void,
  origin: string
): Promise<{ text: string; status: number }> {
  const people = await readPeople();
  const person = people.find((other) => other.id === LINK_KEY.exec(key)?.[1]);
  const hash = hashKey(key);
  const id = Object.entries(person?.budgetKeys ?? {}).find(([, saved]) => saved === hash)?.[0];
  if (!person?.active || !id) {
    return { text: 'This link no longer works. Copy a new one in HomeKart.', status: 401 };
  }
  const budget = await findOwnBudget(person, people, id);
  if (!budget || !person.canRecord) {
    return { text: 'You can’t add to this budget any more.', status: 403 };
  }
  const { name, trip } = budget;
  if (trip?.end) {
    return { text: `${name} has ended. Open it again in HomeKart to add to it.`, status: 409 };
  }

  const parsed = trip ? parseTripLine(entry) : parseSmartLine(entry);
  const amount = readAmount(parsed?.amount);
  if (!parsed || amount === null) {
    const example = trip ? 'Dinner 420 food' : 'Eggs, chicken 210';
    return { text: `Not added. Type what it was and the price, such as ${example}.`, status: 400 };
  }
  const items = capitalizeItems(parsed.items.slice(0, MAX_ITEMS));
  const date = getMaldivesDateKey();
  const said = `Added to ${name}: ${items}, ${figure(amount)}`;

  if (trip) {
    const type = 'type' in parsed ? (parsed.type as TripType) : 'misc';
    const added = new Date().toISOString();
    await addItem(trip.id, {
      id: crypto.randomUUID(),
      items,
      amount,
      type,
      date,
      by: person.id,
      added,
    });
    return { text: `${said} (${TRIP_TYPE_INFO[type].label})`, status: 200 };
  }

  const monthKey = getMaldivesMonthKey();
  const { error } = await getSupabaseAdmin()
    .from('homekart_entries')
    .insert([{ env_key: id, month_key: monthKey, items, amount, entry_date: date }]);
  if (error) throw new Error(error.message);
  later(() => alertIfNearBudget(id, origin));
  later(() =>
    notifyHomeEntries({
      by: person.id,
      envKey: id,
      monthKey,
      entries: [{ items, amount }],
      origin,
    })
  );
  return { text: said, status: 200 };
}
