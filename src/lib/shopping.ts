import { NextRequest, NextResponse } from 'next/server';
import { denyApp, denyEnv } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabase';

// Stored in homekart_settings, one row per item so two devices can edit at once.
const ITEM_PREFIX = 'shop:';
const LIST_PREFIX = 'shoplist:';
/** The list everyone starts with. It can't be deleted, and has a row only once renamed. */
export const MAIN_LIST = 'main';
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

type EnvKey = 'mine' | 'spouse';

export interface ShoppingItem {
  id: string;
  text: string;
  added: string;
  list: string;
}

export interface ShoppingState {
  lists: Array<{ id: string; name: string }>;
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
  const mainName: string = mainRow ? JSON.parse(mainRow.value).name : 'Main';
  const lists = rows
    .filter(({ key, id }) => id !== MAIN_LIST && key === listKey(envKey, id))
    .map(({ id, value }) => ({ id, ...JSON.parse(value) }))
    .sort(byAge)
    .map(({ id, name }) => ({ id, name }));
  const known = new Set(lists.map((list) => list.id));
  const items = rows
    .filter(({ key, id }) => itemKeys(envKey, id).includes(key))
    .map(({ id, value }) => {
      const { text, added, list } = JSON.parse(value);
      // An item added just as its list was deleted moves to the main one.
      return { id, text, added, list: known.has(list) ? list : MAIN_LIST };
    })
    .sort(byAge);
  return { lists: [{ id: MAIN_LIST, name: mainName }, ...lists], items };
}

export function shoppingFailed(err: unknown) {
  console.error('Shopping list failed', err);
  return NextResponse.json({ error: 'Could not update the shopping list.' }, { status: 500 });
}
