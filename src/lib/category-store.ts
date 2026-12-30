import {
  categoryOf,
  isCategoryId,
  MONTHLY_CATEGORIES,
  readCategories,
  type Category,
} from '@/lib/categories';
import { chunksOf, entryMarks } from '@/lib/entry-marks';
import { backupNames, findBudget, type Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { recorders } from '@/lib/recorders';
import { getSupabaseAdmin } from '@/lib/supabase';

// The categories of monthly budgets: one homekart_settings row for each budget's
// own, and one for each item that has one. Short-term budgets keep theirs inside
// the budget and the item.
const LIST = ':categories';
const TYPE = 'entry-type:';
export const CATEGORY_BACKUP_LIST = '(Categories)';
/** So a cell of the backup file still fits in a spreadsheet. */
const TYPES_IN_ROW = 400;

const table = () => getSupabaseAdmin().from('homekart_settings');

/** A monthly budget's categories, or null when none were ever changed. */
export async function readBudgetCategories(envKey: EnvKey): Promise<Category[] | null> {
  const { data, error } = await table()
    .select('value')
    .eq('key', envKey + LIST)
    .maybeSingle();
  if (error) throw new Error(error.message);
  try {
    return data && readCategories(JSON.parse(data.value));
  } catch {
    return null;
  }
}

export async function saveBudgetCategories(envKey: EnvKey, list: Category[]): Promise<void> {
  const { error } = await table().upsert(
    { key: envKey + LIST, value: JSON.stringify(list), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
  if (error) throw new Error(error.message);
}

const types = entryMarks(TYPE);
/** What each of these items went on, for those that say. */
export const readTypes = types.read;
export const saveTypes = types.save;
export const removeTypes = types.remove;

/** Adds what each went on, and the budget's categories, or null when it uses none. */
export async function withTypes<T extends { id: string }>(
  envKey: EnvKey,
  loading: Promise<T[]>
): Promise<{ entries: Array<T & { type?: string }>; categories: Category[] | null }> {
  const [entries, categories] = await Promise.all([loading, readBudgetCategories(envKey)]);
  // Nothing can have one before the budget does.
  if (!categories) return { entries, categories };
  const types = await readTypes(entries.map(({ id }) => id));
  return {
    entries: entries.map((entry) => {
      const type = types.get(entry.id);
      return type ? { ...entry, type } : entry;
    }),
    categories,
  };
}

/** How many items went on a category somebody made. Its id is used in no other budget. */
export async function countUses(categoryId: string): Promise<number> {
  const { data, error } = await table()
    .select('key')
    .like('key', `${TYPE}%`)
    .eq('value', categoryId);
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** The rows for a backup file, in its column order, for the budgets of these items. */
export async function categoryBackupRows(
  /** Every item in the file, by budget. */
  items: Map<EnvKey, string[]>,
  envKeys: EnvKey[],
  people: Person[]
): Promise<unknown[][]> {
  const lists = await Promise.all(
    envKeys.map(async (envKey) => ({ envKey, categories: await readBudgetCategories(envKey) }))
  );
  const used = lists.filter(({ categories }) => categories !== null);
  const types = await readTypes(used.flatMap(({ envKey }) => items.get(envKey) ?? []));
  const shared = envKeys.filter((envKey) => findBudget(envKey, people));
  const by = await recorders.read(shared.flatMap((envKey) => items.get(envKey) ?? []));
  const rowOf = (envKey: EnvKey) => {
    const [budget] = backupNames(envKey, people);
    return (says: string, data: object) => [
      CATEGORY_BACKUP_LIST,
      null,
      null,
      `${budget}: ${says}`,
      null,
      null,
      null,
      JSON.stringify({ budget, ...data }),
    ];
  };
  const recorded = shared.flatMap((envKey) => {
    const known = (items.get(envKey) ?? []).flatMap((id) => {
      const person = by.get(id);
      return person ? [[id, person]] : [];
    });
    return chunksOf(known, TYPES_IN_ROW).map((chunk) =>
      rowOf(envKey)(`who recorded ${chunk.length} ${chunk.length === 1 ? 'item' : 'items'}`, {
        by: Object.fromEntries(chunk),
      })
    );
  });
  const categorised = used.flatMap(({ envKey, categories }) => {
    const row = rowOf(envKey);
    const typed = (items.get(envKey) ?? []).flatMap((id) => {
      const type = types.get(id);
      return type ? [[id, type]] : [];
    });
    const on = (categories ?? []).filter((category) => category.on).map(({ name }) => name);
    return [
      row(`categories ${on.join(', ') || 'off'}`, { categories }),
      ...chunksOf(typed, TYPES_IN_ROW).map((chunk) =>
        row(`category of ${chunk.length} ${chunk.length === 1 ? 'item' : 'items'}`, {
          types: Object.fromEntries(chunk),
        })
      ),
    ];
  });
  return [...categorised, ...recorded];
}

/**
 * Puts back the categories of items that were just added back, and who recorded them. What is stored
 * now is left as it is, except that a category they need is added to it.
 */
export async function restoreCategories(
  cells: string[][],
  /** What the budget is called in the file. */
  names: string[],
  envKey: EnvKey,
  addedIds: Set<string>
): Promise<void> {
  let inFile: Category[] | null = null;
  const types = new Map<string, string>();
  const by = new Map<string, string>();
  for (const row of cells) {
    try {
      const data = JSON.parse(row[7] ?? '');
      if (!names.includes(data.budget)) continue;
      inFile = readCategories(data.categories) ?? inFile;
      for (const [id, type] of Object.entries(data.types ?? {})) {
        if (addedIds.has(id) && isCategoryId(type)) types.set(id, type);
      }
      for (const [id, person] of Object.entries(data.by ?? {})) {
        if (addedIds.has(id) && isCategoryId(person)) by.set(id, person);
      }
    } catch {
      // The items themselves are what matters.
    }
  }
  await recorders.save(by);
  if (!inFile) return;
  const now = await readBudgetCategories(envKey);
  const needed = new Set(types.values());
  const list = now
    ? [
        ...now,
        ...[...needed]
          .filter((id) => !now.some((category) => category.id === id))
          .map((id) => categoryOf(inFile, id)),
      ]
    : inFile;
  if (!now || list.length > now.length) await saveBudgetCategories(envKey, list);
  await saveTypes(types);
}

/** What a budget has now: its own, or what each starts with. */
export const categoriesNow = async (envKey: EnvKey) =>
  (await readBudgetCategories(envKey)) ?? MONTHLY_CATEGORIES;
