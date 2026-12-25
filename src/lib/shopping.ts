import { NextRequest, NextResponse } from 'next/server';
import { denyApp, denyEnv } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabase';

// Stored in homekart_settings, one row per item so two devices can edit at once.
const ITEM_PREFIX = 'shop:';
const LIST_PREFIX = 'shoplist:';
/** The list everyone starts with. It can't be deleted, and has a row only once renamed. */
export const MAIN_LIST = 'main';
export const MAX_ITEMS = 200;
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

type EnvKey = 'mine' | 'spouse';

export interface ShoppingItem {
  id: string;
  text: string;
  added: string;
  list: string;
}

export interface ShoppingState {
  /** `keep` lists are unticked when finished, to use again. */
  lists: Array<{ id: string; name: string; keep: boolean }>;
  items: ShoppingItem[];
}

export const listKey = (envKey: EnvKey, id: string) => `${LIST_PREFIX}${envKey}:${id}`;

/**
 * Where an item may be stored. Items from when the list was shared have no name
 * in their key, and show for both people until removed.
 */
export function itemKeys(envKey: EnvKey, id: string): string[] {
  return [`${ITEM_PREFIX}${envKey}:${id}`, ITEM_PREFIX + id];
}

export async function denyShopping(req: NextRequest, envKey: EnvKey, write = false) {
  return denyApp(req, write) ?? (await denyEnv(req, envKey));
}

export async function readShopping(envKey: EnvKey): Promise<ShoppingState> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .like('key', 'shop%');
  if (error) throw new Error(error.message);

  const rows = (data ?? []).map((row) => ({
    key: row.key as string,
    id: (row.key as string).split(':').pop() ?? '',
    value: row.value as string,
  }));
  const byAge = (a: { added: string; id: string }, b: { added: string; id: string }) =>
    a.added.localeCompare(b.added) || a.id.localeCompare(b.id);

  const mainRow = rows.find(({ key }) => key === listKey(envKey, MAIN_LIST));
  const main = { name: 'Main', keep: false, ...(mainRow ? JSON.parse(mainRow.value) : {}) };
  const lists = rows
    .filter(({ key, id }) => id !== MAIN_LIST && key === listKey(envKey, id))
    .map(({ id, value }) => ({ id, ...JSON.parse(value) }))
    .sort(byAge)
    .map(({ id, name, keep }) => ({ id, name, keep: keep === true }));
  const known = new Set(lists.map((list) => list.id));
  const items = rows
    .filter(({ key, id }) => itemKeys(envKey, id).includes(key))
    .map(({ id, value }) => {
      const { text, added, list } = JSON.parse(value);
      // An item added just as its list was deleted moves to the main one.
      return { id, text, added, list: known.has(list) ? list : MAIN_LIST };
    })
    .sort(byAge);
  return { lists: [{ id: MAIN_LIST, name: main.name, keep: main.keep === true }, ...lists], items };
}

/** Adds items to a list, skipping any already on it. */
export async function addShoppingItems(
  envKey: EnvKey,
  list: string,
  rawTexts: string[]
): Promise<{ added: string[] } | { error: string; status: number }> {
  const texts = rawTexts.map((text) => text.trim().slice(0, 80)).filter(Boolean);
  if (texts.length === 0) return { error: 'Nothing to add.', status: 400 };

  const { lists, items } = await readShopping(envKey);
  if (!lists.some((other) => other.id === list)) {
    return { error: 'That list was deleted.', status: 404 };
  }
  const known = new Set(
    items.filter((item) => item.list === list).map((item) => item.text.toLowerCase())
  );
  const added: string[] = [];
  for (const text of texts) {
    if (known.has(text.toLowerCase())) continue;
    known.add(text.toLowerCase());
    added.push(text);
  }
  if (items.length + added.length > MAX_ITEMS) {
    return { error: 'The shopping list is full.', status: 400 };
  }
  if (added.length > 0) {
    const now = Date.now();
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .insert(
        added.map((text, i) => {
          const time = new Date(now + i).toISOString();
          return {
            key: itemKeys(envKey, crypto.randomUUID())[0],
            value: JSON.stringify({ text, added: time, list }),
            updated_at: time,
          };
        })
      );
    if (error) throw new Error(error.message);
  }
  return { added };
}

export function shoppingFailed(err: unknown) {
  console.error('Shopping list failed', err);
  return NextResponse.json({ error: 'Could not update the shopping list.' }, { status: 500 });
}
