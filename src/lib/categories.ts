import { round } from '@/lib/money';

// What spending can go on. Each budget has categories of its own.

export const CATEGORY_ICONS = [
  'plane',
  'car',
  'air and land',
  'fuel',
  'bus',
  'ship',
  'bed',
  'house',
  'key',
  'food',
  'coffee',
  'cart',
  'bag',
  'shirt',
  'gift',
  'baby',
  'heart',
  'pill',
  'school',
  'ticket',
  'camera',
  'phone',
  'wifi',
  'power',
  'water',
  'repair',
  'gym',
  'party',
  'flame',
  'tv',
  'shield',
  'bank',
  'card',
  'trash',
  'receipt',
  'dots',
] as const;
export type CategoryIconId = (typeof CATEGORY_ICONS)[number];

/** Written out in full because Tailwind only finds complete class names. */
export const CATEGORY_COLORS = {
  sky: {
    bar: 'bg-sky-500',
    text: 'text-sky-700 dark:text-sky-300',
    soft: 'bg-sky-100 dark:bg-sky-900/60',
  },
  violet: {
    bar: 'bg-violet-500',
    text: 'text-violet-700 dark:text-violet-300',
    soft: 'bg-violet-100 dark:bg-violet-900/60',
  },
  emerald: {
    bar: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-300',
    soft: 'bg-emerald-100 dark:bg-emerald-900/60',
  },
  pink: {
    bar: 'bg-pink-500',
    text: 'text-pink-700 dark:text-pink-300',
    soft: 'bg-pink-100 dark:bg-pink-900/60',
  },
  amber: {
    bar: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-300',
    soft: 'bg-amber-100 dark:bg-amber-900/60',
  },
  red: {
    bar: 'bg-red-500',
    text: 'text-red-700 dark:text-red-300',
    soft: 'bg-red-100 dark:bg-red-900/60',
  },
  slate: {
    bar: 'bg-slate-500',
    text: 'text-slate-600 dark:text-slate-300',
    soft: 'bg-slate-200 dark:bg-slate-700',
  },
  indigo: {
    bar: 'bg-indigo-500',
    text: 'text-indigo-700 dark:text-indigo-300',
    soft: 'bg-indigo-100 dark:bg-indigo-900/60',
  },
  orange: {
    bar: 'bg-orange-500',
    text: 'text-orange-700 dark:text-orange-300',
    soft: 'bg-orange-100 dark:bg-orange-900/60',
  },
  teal: {
    bar: 'bg-teal-500',
    text: 'text-teal-700 dark:text-teal-300',
    soft: 'bg-teal-100 dark:bg-teal-900/60',
  },
} as const;
/** How a category within, near and over its limit is written. */
export const LEVEL_TEXT = [
  'text-ui-600',
  'text-amber-700 dark:text-amber-300',
  'text-rose-700 dark:text-rose-300',
] as const;
export const LEVEL_BAR = ['bg-emerald-600', 'bg-amber-600', 'bg-rose-600'] as const;
export type CategoryColor = keyof typeof CATEGORY_COLORS;

export interface Category {
  id: string;
  name: string;
  icon: CategoryIconId;
  color: CategoryColor;
  /** Whether it can be chosen when adding. What has it already keeps it. */
  on: boolean;
  /** The most to spend on it: in a month, or in all of a short-term budget. */
  limit?: number | null;
}

/** Its limit while it is in use, or 0. */
export const limitOf = ({ on, limit }: Category) => (on && limit) || 0;

const make = (
  id: string,
  name: string,
  icon: CategoryIconId,
  color: CategoryColor,
  on: boolean
): Category => ({ id, name, icon, color, on });

/** What a short-term budget has until its categories are changed. */
export const TRIP_CATEGORIES: Category[] = [
  make('travel', 'Travel', 'plane', 'sky', true),
  make('room', 'Accommodation', 'bed', 'violet', true),
  make('food', 'Food', 'food', 'emerald', true),
  make('gifts', 'Gifts', 'gift', 'pink', true),
  make('shopping', 'Shopping', 'bag', 'amber', true),
  make('medical', 'Medical', 'heart', 'red', true),
  make('rent', 'Rent', 'key', 'indigo', false),
  make('fuel', 'Fuel', 'fuel', 'orange', false),
  make('misc', 'Misc', 'dots', 'slate', true),
];

/** What a monthly budget has. All are off, so one that needs none looks as it did without. */
export const MONTHLY_CATEGORIES: Category[] = [
  make('groceries', 'Groceries', 'cart', 'emerald', false),
  make('food', 'Eating Out', 'food', 'orange', false),
  make('rent', 'Rent', 'key', 'indigo', false),
  make('bills', 'Bills', 'power', 'violet', false),
  make('fuel', 'Fuel', 'fuel', 'red', false),
  make('travel', 'Travel', 'plane', 'sky', false),
  make('shopping', 'Shopping', 'bag', 'amber', false),
  make('gifts', 'Gifts', 'gift', 'pink', false),
  make('medical', 'Medical', 'heart', 'teal', false),
  make('misc', 'Misc', 'dots', 'slate', false),
];

const PRESET_IDS = new Set([...TRIP_CATEGORIES, ...MONTHLY_CATEGORIES].map(({ id }) => id));
/** Those the app came with can be switched off, but not deleted. */
export const isPreset = (id: string) => PRESET_IDS.has(id);

const MAX_CATEGORIES = 30;
export const MAX_CATEGORY_NAME = 20;
export const isCategoryId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value);

const MAX_LIMIT = 99_999_999;
/** An amount above 0, or null. */
function readLimit(raw: unknown): number | null {
  const limit = raw === null || raw === '' ? 0 : round(Number(raw));
  return limit > 0 && limit <= MAX_LIMIT ? limit : null;
}

/** A category as it is stored or sent, or null when it is unusable. */
export function readCategory(raw: unknown): Category | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, name, icon, color, on, limit: rawLimit } = raw as Record<string, unknown>;
  const clean = String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, MAX_CATEGORY_NAME)
    .trim();
  const knownIcon = CATEGORY_ICONS.find((option) => option === icon);
  if (!isCategoryId(id) || !clean || !knownIcon) return null;
  if (typeof color !== 'string' || !Object.hasOwn(CATEGORY_COLORS, color)) return null;
  const limit = rawLimit === undefined ? null : readLimit(rawLimit);
  return {
    id,
    name: clean,
    icon: knownIcon,
    color: color as CategoryColor,
    on: on === true,
    ...(limit ? { limit } : {}),
  };
}

/** A budget's categories as they are stored, or null when there are none to use. */
export function readCategories(raw: unknown): Category[] | null {
  if (!Array.isArray(raw)) return null;
  const list = raw
    .slice(0, MAX_CATEGORIES)
    .map(readCategory)
    .filter((category) => category !== null);
  return list.length > 0 ? list : null;
}

/** Adds a category or changes the one with its id, or says what is wrong. */
export function withCategory(list: Category[], raw: unknown): Category[] | string {
  const category = readCategory(raw);
  if (!category) return 'Enter a name and choose an icon.';
  const { limit } = raw as Record<string, unknown>;
  const isNone = limit === undefined || limit === null || limit === '' || Number(limit) === 0;
  if (!isNone && !category.limit) return 'Enter the limit as a number.';
  const same = (name: string) => name.toLowerCase() === category.name.toLowerCase();
  if (list.some(({ id, name }) => id !== category.id && same(name))) {
    return `There is already a category called ${category.name}.`;
  }
  if (list.some(({ id }) => id === category.id)) {
    return list.map((other) => {
      if (other.id !== category.id) return other;
      // An app opened before there were limits says nothing about it.
      return limit === undefined && other.limit ? { ...category, limit: other.limit } : category;
    });
  }
  if (list.length >= MAX_CATEGORIES) return `A budget can have ${MAX_CATEGORIES} categories.`;
  // Misc stays last.
  const end = list[list.length - 1]?.id === 'misc' ? list.length - 1 : list.length;
  return [...list.slice(0, end), category, ...list.slice(end)];
}

/** Why one that is used can't be deleted. */
export const usedBy = (count: number) =>
  `It is used by ${count} ${count === 1 ? 'item' : 'items'}. Switch it off instead.`;

/** The category with this id. One that is gone still has something to show. */
export const categoryOf = (list: Category[], id: string): Category =>
  list.find((category) => category.id === id) ?? make(id, 'Other', 'dots', 'slate', false);

/** Those to choose from: the ones switched on, and what it already has. */
export const choicesFor = (list: Category[], current?: string | null) =>
  list.filter(({ id, on }) => on || id === current);

/** What was spent on each category, in their order, and on none of them. */
export function byCategory(
  items: Array<{ type?: string | null; amount: number }>,
  list: Category[]
): Array<{ category: Category | null; amount: number }> {
  const totals = new Map<string | null, number>();
  for (const { type, amount } of items) {
    const id = type ?? null;
    totals.set(id, round((totals.get(id) ?? 0) + Number(amount || 0)));
  }
  const place = (id: string | null) => {
    const index = list.findIndex((category) => category.id === id);
    return id === null ? list.length + 1 : index < 0 ? list.length : index;
  };
  return [...totals]
    .filter(([, amount]) => amount !== 0)
    .sort(([a], [b]) => place(a) - place(b))
    .map(([id, amount]) => ({ category: id === null ? null : categoryOf(list, id), amount }));
}

/**
 * Takes the category off the end of a line, as in "Dinner 420 food". A line that
 * is only a category and an amount, as in "Food 420", has it too.
 */
export function splitCategory(
  line: string,
  list: Category[],
  /** Other words for some of them. */
  words: Record<string, string> = {}
): { before: string; id: string } | null {
  const names = [
    ...list.map(({ id, name }): [string, string] => [name.toLowerCase(), id]),
    ...Object.entries(words).filter(([, id]) => list.some((category) => category.id === id)),
  ].sort(([a], [b]) => b.length - a.length);
  const text = line.trim().replace(/\.$/, '');
  const lower = text.toLowerCase();
  for (const [name, id] of names) {
    if (!lower.endsWith(name)) continue;
    const before = text.slice(0, text.length - name.length);
    if (/[\s,]$/.test(before)) return { before: before.replace(/[\s,]+$/, ''), id };
  }
  return null;
}
/** The category with exactly this name, or null. */
export function namedCategory(
  name: string,
  list: Category[],
  words: Record<string, string> = {}
): string | null {
  const wanted = name.trim().toLowerCase();
  const id = list.find((category) => category.name.toLowerCase() === wanted)?.id ?? words[wanted];
  return id && list.some((category) => category.id === id) ? id : null;
}
