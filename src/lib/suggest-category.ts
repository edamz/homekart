import { MONTHLY_CATEGORIES, TRIP_CATEGORIES, type Category } from '@/lib/categories';
import { splitItems } from '@/lib/prices';
import { plainItemName } from '@/lib/usual';

// Chooses a category from what is typed: what the same thing went on last time,
// then a category's own name, then words that belong to those the app came with.

const WORDS: Record<string, string> = {
  travel:
    'taxi cab bus flight flights ferry boat speedboat train metro airport ticket tickets visa toll uber grab parking',
  room: 'hotel resort guesthouse room hostel airbnb villa lodge',
  food: 'breakfast lunch dinner snack snacks coffee cafe restaurant pizza burger takeaway tea meal',
  groceries:
    'eggs egg milk rice chicken fish bread sugar flour oil onion onions potato potatoes vegetables fruit fruits grocery diapers',
  gifts: 'gift present presents souvenir souvenirs flowers',
  shopping: 'shoes clothes shirt dress bag toys toy',
  medical: 'medicine medicines doctor hospital pharmacy clinic panadol dentist tablets',
  rent: 'rent',
  fuel: 'petrol diesel fuel',
  bills: 'electricity electric internet wifi insurance bill',
};
const WORD_IDS = new Map(
  Object.entries(WORDS).flatMap(([id, words]) =>
    words.split(' ').map((word): [string, string] => [word, id])
  )
);
/** Its words no longer fit one that was renamed. */
const isAsMade = ({ id, name }: Category) =>
  [...TRIP_CATEGORIES, ...MONTHLY_CATEGORIES].some(
    (preset) => preset.id === id && preset.name === name
  );

const keyOf = (text: string) => plainItemName(text).toLowerCase().replace(/\s+/g, ' ');
const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const hasWords = (text: string, part: string) =>
  ` ${wordsOf(text).join(' ')} `.includes(` ${wordsOf(part).join(' ')} `);

/** What each thing went on the last time, by plain name. The items come oldest first. */
export function learnCategories(
  items: Array<{ items: string; type?: string | null }>
): Record<string, string> {
  const known = new Map<string, string>();
  for (const { items: name, type } of items) {
    if (!type) continue;
    for (const part of new Set([name, ...splitItems(name)])) {
      const key = keyOf(part);
      if (key.length >= 2) known.set(key, type);
    }
  }
  return Object.fromEntries(known);
}

/** The category that fits what is typed, from those switched on, or null. */
export function suggestCategory(
  typed: string,
  learned: Record<string, string>,
  categories: Category[]
): string | null {
  const choices = categories.filter(({ on }) => on);
  const pick = (id: string | undefined) =>
    id !== undefined && choices.some((choice) => choice.id === id) ? id : null;
  const names = [typed, ...splitItems(typed)].map(keyOf).filter((name) => name.length >= 2);
  if (choices.length === 0 || names.length === 0) return null;

  for (const name of names) {
    const same = Object.hasOwn(learned, name) ? pick(learned[name]) : null;
    if (same) return same;
  }
  // "Taxi to airport" after "Taxi". The longest name says the most.
  const inside = Object.keys(learned)
    .filter((name) => name.length >= 3 && pick(learned[name]) && hasWords(typed, name))
    .sort((a, b) => b.length - a.length)[0];
  if (inside) return learned[inside];

  const named = choices.find(({ name }) => hasWords(typed, name));
  if (named) return named.id;
  for (const word of wordsOf(typed)) {
    const id = pick(WORD_IDS.get(word));
    if (id && choices.some((choice) => choice.id === id && isAsMade(choice))) return id;
  }
  return null;
}
