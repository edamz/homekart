import {
  categoryOf,
  isCategoryId,
  MONTHLY_CATEGORIES,
  readCategories,
  type Category,
} from '@/lib/categories';
import { backupNames, type Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { fetchAllRows, getSupabaseAdmin } from '@/lib/supabase';

// The categories of monthly budgets: one homekart_settings row for each budget's
// own, and one for each item that has one. Short-term budgets keep theirs inside
// the budget and the item.
const LIST = ':categories';
const TYPE = 'entry-type:';
export const CATEGORY_BACKUP_LIST = '(Categories)';
/** Ids in one request, so its address doesn't get too long. */
const CHUNK = 100;
/** With more ids than this, reading them all takes fewer requests. */
const MANY = 500;
/** So a cell of the backup file still fits in a spreadsheet. */
const TYPES_IN_ROW = 400;

const table = () => getSupabaseAdmin().from('homekart_settings');
const chunksOf = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size)
  );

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

/** What each of these items went on, for those that say. */
export async function readTypes(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows =
    ids.length > MANY
      ? await fetchAllRows<{ key: string; value: string }>((from, to) =>
          table()
            .select('key, value')
            .like('key', `${TYPE}%`)
            .order('key', { ascending: true })
            .range(from, to)
        )
      : (
          await Promise.all(
            chunksOf(ids, CHUNK).map(async (chunk) => {
              const { data, error } = await table()
                .select('key, value')
                .in(
                  'key',
                  chunk.map((id) => TYPE + id)
                );
              if (error) throw new Error(error.message);
              return (data ?? []) as Array<{ key: string; value: string }>;
            })
          )
        ).flat();
  return new Map(rows.map(({ key, value }) => [key.slice(TYPE.length), value]));
}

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

/** Says what these went on. */
export async function saveTypes(types: Map<string, string>): Promise<void> {
  if (types.size === 0) return;
  const updated_at = new Date().toISOString();
  const { error } = await table().upsert(
    [...types].map(([id, value]) => ({ key: TYPE + id, value, updated_at })),
    { onConflict: 'key' }
  );
  if (error) throw new Error(error.message);
}

export async function removeTypes(ids: string[]): Promise<void> {
  for (const chunk of chunksOf(ids, CHUNK)) {
    const { error } = await table()
      .delete()
      .in(
        'key',
        chunk.map((id) => TYPE + id)
      );
    if (error) throw new Error(error.message);
  }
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
  return used.flatMap(({ envKey, categories }) => {
    const [budget] = backupNames(envKey, people);
    const row = (says: string, data: object) => [
      CATEGORY_BACKUP_LIST,
      null,
      null,
      `${budget}: ${says}`,
      null,
      null,
      null,
      JSON.stringify({ budget, ...data }),
    ];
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
}

/**
 * Puts back the categories of items that were just added back. What is stored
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
  for (const row of cells) {
    try {
      const data = JSON.parse(row[7] ?? '');
      if (!names.includes(data.budget)) continue;
      inFile = readCategories(data.categories) ?? inFile;
      for (const [id, type] of Object.entries(data.types ?? {})) {
        if (addedIds.has(id) && isCategoryId(type)) types.set(id, type);
      }
    } catch {
      // The items themselves are what matters.
    }
  }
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
