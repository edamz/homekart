import { figure } from '@/lib/money';
import { alertSpending, alertTripLimits } from '@/lib/limit-alerts';
import { ownTitle } from '@/lib/budget-name';
import { categoryOf, namedCategory, splitCategory, type Category } from '@/lib/categories';
import { readBudgetCategories, saveTypes } from '@/lib/category-store';
import { readHomeInfo } from '@/lib/home-list';
import { capitalizeItems } from '@/lib/item-name';
import { budgetRole, findBudget, hashKey, isAdmin, readPeople, type Person } from '@/lib/people';
import { roleIn } from '@/lib/people-types';
import { notifyHomeEntries, notifyTripAdded } from '@/lib/push';
import {
  getMaldivesDateKey,
  getMaldivesMonthKey,
  getSupabaseAdmin,
  parseSmartLine,
} from '@/lib/supabase';
import { saveRecorder } from '@/lib/recorders';
import type { Trip } from '@/lib/trip-types';
import { addItem, isId, readAmount, readTrip } from '@/lib/trips';

// A link for an iPhone Shortcut that adds to one budget, for one person.

const LINK_KEY = /^hb_([a-z0-9]+)_[0-9a-f]+$/;
const MAX_ITEMS = 200;

export const isBudgetKey = (key: string | null): key is string => LINK_KEY.test(key ?? '');

/** A budget this person may add to: their own spending, a separate or a short-term one. */
export async function findOwnBudget(
  person: Person,
  people: Person[],
  id: unknown
): Promise<{ name: string; trip: Trip | null; canAdd: boolean } | null> {
  if (typeof id !== 'string') return null;
  if (id === person.id) {
    const canAdd = budgetRole(person, id, people) !== 'viewer';
    return { name: ownTitle(person.role, (await readHomeInfo()).name), trip: null, canAdd };
  }
  const budget = findBudget(id, people);
  if (budget) {
    const role = budgetRole(person, id, people);
    return role && { name: budget.name, trip: null, canAdd: role !== 'viewer' };
  }
  const trip = isId(id) ? await readTrip(id) : null;
  if (!trip?.members.includes(person.id)) return null;
  const canAdd = roleIn(trip, { id: person.id, admin: isAdmin(person) }) !== 'viewer';
  return { name: trip.name, trip, canAdd };
}

/** Other words for a category, besides its name. */
const CATEGORY_WORDS = { accomodation: 'room', room: 'room', gift: 'gifts' };

/** Reads "Dinner 420 food", with the category in `type`, or null in it without one. */
export function parseLinkLine(
  line: string,
  categories: Category[]
): { items: string; amount: number; type: string | null } | null {
  const found = splitCategory(line, categories, CATEGORY_WORDS);
  const before = found && parseSmartLine(found.before);
  if (before) return { ...before, type: found.id };
  const parsed = parseSmartLine(line.trim());
  return parsed && { ...parsed, type: namedCategory(parsed.items, categories, CATEGORY_WORDS) };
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
  if (!budget?.canAdd) {
    return { text: 'You can’t add to this budget any more.', status: 403 };
  }
  const { name, trip } = budget;
  if (trip?.end) {
    return { text: `${name} has ended. Open it again in HomeKart to add to it.`, status: 409 };
  }

  const categories =
    trip?.categories ?? ((await readBudgetCategories(id)) ?? []).filter(({ on }) => on);
  const parsed = parseLinkLine(entry, categories);
  const amount = readAmount(parsed?.amount);
  if (!parsed || amount === null) {
    const example = trip ? 'Dinner 420 food' : 'Eggs, chicken 210';
    return { text: `Not added. Type what it was and the price, such as ${example}.`, status: 400 };
  }
  const items = capitalizeItems(parsed.items.slice(0, MAX_ITEMS));
  const date = getMaldivesDateKey();
  const said = `Added to ${name}: ${items}, ${figure(amount)}`;

  if (trip) {
    const type =
      parsed.type ?? (categories.some((one) => one.id === 'misc') ? 'misc' : categories[0].id);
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
    later(() => alertTripLimits(trip, origin));
    later(() => notifyTripAdded(trip, person.id, { items, amount, date }, origin));
    return { text: `${said} (${categoryOf(categories, type).name})`, status: 200 };
  }

  const monthKey = getMaldivesMonthKey();
  const entryId = crypto.randomUUID();
  const { error } = await getSupabaseAdmin()
    .from('homekart_entries')
    .insert([{ id: entryId, env_key: id, month_key: monthKey, items, amount, entry_date: date }]);
  if (error) throw new Error(error.message);
  await saveRecorder(id, [entryId], person.id);
  if (parsed.type) {
    // It is added already, so a problem with this must not make them add it again.
    await saveTypes(new Map([[entryId, parsed.type]])).catch((err) =>
      console.error('Saving the category failed', err)
    );
  }
  later(() => alertSpending(id, origin));
  later(() =>
    notifyHomeEntries({
      by: person.id,
      envKey: id,
      monthKey,
      entries: [{ items, amount }],
      origin,
    })
  );
  const went = parsed.type ? ` (${categoryOf(categories, parsed.type).name})` : '';
  return { text: said + went, status: 200 };
}
