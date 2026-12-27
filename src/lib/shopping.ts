import type { StoredItem } from '@/lib/bought';
import { capitalizeItems } from '@/lib/item-name';
import { inHome } from '@/lib/home-rules';
import { NextRequest, NextResponse } from 'next/server';
import { getPeople, getPerson, requireApp, requireList } from '@/lib/access';
import type { Person } from '@/lib/people';
import { HOME_TO_BUY, partnerOf, type EnvKey } from '@/lib/people-types';
import { notifyHomeToBuy, notifySharedList } from '@/lib/push';
import { getSupabaseAdmin } from '@/lib/supabase';

// Stored in homekart_settings, one row per item so two devices can edit at once.
const ITEM_PREFIX = 'shop:';
const LIST_PREFIX = 'shoplist:';
/** The list everyone starts with. It can't be deleted, and has a row only once renamed. */
export const MAIN_LIST = 'main';
export const MAX_ITEMS = 200;
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export interface ShoppingItem {
  id: string;
  text: string;
  added: string;
  list: string;
  ticked: boolean;
  /** On the Home list, who else ticked it. They pay for it, not the person looking. */
  got_by?: string;
  /** Where it is stored, which for a shared list can be with the other person. */
  key: string;
}

export interface ShoppingListRow {
  id: string;
  name: string;
  /** Unticked when finished, to use again. */
  keep: boolean;
  /** Shown to both people. Only the owner can change this. */
  shared: boolean;
  owner: EnvKey;
}

export interface ShoppingState {
  lists: ShoppingListRow[];
  items: ShoppingItem[];
}

export const listKey = (envKey: EnvKey, id: string) => `${LIST_PREFIX}${envKey}:${id}`;

/**
 * Where an item may be stored. Items from when the list was shared have no name
 * in their key, and show for both Adam and Amee until removed.
 */
export function itemKeys(envKey: EnvKey, id: string): string[] {
  const own = `${ITEM_PREFIX}${envKey}:${id}`;
  return partnerOf(envKey) ? [own, ITEM_PREFIX + id] : [own];
}

export async function denyShopping(req: NextRequest, envKey: EnvKey, write = false) {
  return (await requireApp(req, write)) ?? (await requireList(req, envKey, write));
}

/** Someone who shares the Home To Buy list, and everyone, to name who ticked what. */
export interface HomeShopper {
  me: EnvKey;
  people: Person[];
}

/** Who is making a change. Until personal sign-ins are on, that is only known by the list. */
export const shopperId = async (req: NextRequest, envKey: EnvKey): Promise<EnvKey> =>
  (await getPerson(req))?.id ?? envKey;

/** Null unless the person and the list are both in a home budget of two or more. */
export function homeShopper(
  person: Person | null,
  envKey: EnvKey,
  people: Person[]
): HomeShopper | null {
  const home = people.filter((other) => inHome(other) && other.active);
  const isIn = (id?: EnvKey) => home.some((other) => other.id === id);
  return home.length > 1 && person && isIn(person.id) && isIn(envKey)
    ? { me: person.id, people }
    : null;
}

export async function getHomeShopper(
  req: NextRequest,
  envKey: EnvKey
): Promise<HomeShopper | null> {
  const people = await getPeople(req);
  return people.length > 0 ? homeShopper(await getPerson(req), envKey, people) : null;
}

export async function readShopping(
  envKey: EnvKey,
  home: HomeShopper | null
): Promise<ShoppingState> {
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

  const listRows = rows
    .filter(({ key }) => key.startsWith(LIST_PREFIX))
    .map(({ key, id, value }) => {
      const owner: EnvKey = key.split(':')[1];
      const { name, added, keep, shared } = JSON.parse(value);
      return { id, name, added, keep: keep === true, shared: shared === true, owner };
    });
  const main = listRows.find((list) => list.id === MAIN_LIST && list.owner === envKey);
  const others = listRows
    .filter(
      (list) =>
        list.id !== MAIN_LIST &&
        (list.owner === envKey || (list.shared && list.owner === partnerOf(envKey)))
    )
    .sort(byAge)
    .map(({ id, name, keep, shared, owner }) => ({ id, name, keep, shared, owner }));
  if (home) {
    others.unshift({
      id: HOME_TO_BUY,
      name: 'Home',
      keep: false,
      shared: true,
      owner: HOME_TO_BUY,
    });
  }
  const owners = new Map(others.map((list) => [list.id, list.owner]));

  const items: ShoppingItem[] = [];
  for (const { key, id, value } of rows) {
    if (!key.startsWith(ITEM_PREFIX)) continue;
    const { text, added, list, ticked: isTicked, ticked_by } = JSON.parse(value);
    const ticked = isTicked === true;
    const isOwn = itemKeys(envKey, id).includes(key);
    if (isOwn) {
      // An item added just as its list was deleted moves to the main one.
      items.push({
        id,
        text,
        added,
        list: owners.get(list) === envKey ? list : MAIN_LIST,
        ticked,
        key,
      });
    } else if (owners.has(list) && owners.get(list) !== envKey) {
      const got_by =
        list === HOME_TO_BUY && ticked && ticked_by !== home?.me
          ? home?.people.find((person) => person.id === ticked_by)?.name
          : undefined;
      items.push({ id, text, added, list, ticked, key, ...(got_by ? { got_by } : {}) });
    }
  }
  items.sort(byAge);

  return {
    lists: [
      {
        id: MAIN_LIST,
        name: main?.name ?? 'Main',
        keep: main?.keep ?? false,
        shared: false,
        owner: envKey,
      },
      ...others,
    ],
    items,
  };
}

/**
 * Changes part of an item without undoing a change the other phone makes at the
 * same moment. Resolves to false if the item is gone.
 */
export async function patchItem(key: string, change: Partial<StoredItem>): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await supabase
      .from('homekart_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return false;
    const value = JSON.stringify({ ...JSON.parse(data.value), ...change });
    if (value === data.value) return true;
    const { data: updated, error: updateError } = await supabase
      .from('homekart_settings')
      .update({ value, updated_at: new Date().toISOString() })
      .eq('key', key)
      .eq('value', data.value)
      .select('key');
    if (updateError) throw new Error(updateError.message);
    if ((updated ?? []).length > 0) return true;
  }
  throw new Error('The item kept changing');
}

/** Moves an item to another list, unticked. Resolves to false if the item is gone. */
export async function moveItem(
  envKey: EnvKey,
  item: ShoppingItem,
  target: ShoppingListRow,
  text: string
): Promise<boolean> {
  const change = { text, ticked: false, told: false, list: target.id };
  // Items are stored with the list's owner, so a shared list can need a new place.
  const key = itemKeys(target.id === MAIN_LIST ? envKey : target.owner, item.id)[0];
  if (key === item.key) return patchItem(key, change);

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('homekart_settings')
    .select('value')
    .eq('key', item.key)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return false;
  const { error: insertError } = await supabase.from('homekart_settings').insert({
    key,
    value: JSON.stringify({ ...JSON.parse(data.value), ...change }),
    updated_at: new Date().toISOString(),
  });
  if (insertError) throw new Error(insertError.message);
  const { error: deleteError } = await supabase
    .from('homekart_settings')
    .delete()
    .eq('key', item.key);
  if (deleteError) throw new Error(deleteError.message);
  return true;
}

/** Adds items to a list, skipping any already on it. */
export async function addShoppingItems(
  envKey: EnvKey,
  list: string,
  rawTexts: string[],
  home: HomeShopper | null,
  /** Who is adding, to tell them when someone else buys it. */
  by: EnvKey
): Promise<{ added: string[]; list: ShoppingListRow } | { error: string; status: number }> {
  const texts = rawTexts.map((text) => capitalizeItems(text.trim().slice(0, 80))).filter(Boolean);
  if (texts.length === 0) return { error: 'Nothing to add.', status: 400 };

  const { lists, items } = await readShopping(envKey, home);
  const target = lists.find((other) => other.id === list);
  if (!target) {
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
            key: itemKeys(target.owner, crypto.randomUUID())[0],
            value: JSON.stringify({ text, added: time, list, added_by: by }),
            updated_at: time,
          };
        })
      );
    if (error) throw new Error(error.message);
  }
  return { added, list: target };
}

/** Tells those a list is shared with what was added to it. */
export function notifyList(
  envKey: EnvKey,
  list: ShoppingListRow,
  added: string[],
  home: HomeShopper | null,
  origin: string
): Promise<void> {
  return list.id === HOME_TO_BUY && home
    ? notifyHomeToBuy(home.me, added, home.people, origin)
    : notifySharedList(envKey, list, added, origin);
}

export function shoppingFailed(err: unknown) {
  console.error('Shopping list failed', err);
  return NextResponse.json({ error: 'Could not update the shopping list.' }, { status: 500 });
}
