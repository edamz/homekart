import { saveToInbox } from '@/lib/inbox-store';
import { canOpen, listName, readPeople } from '@/lib/people';
import { HOME_TO_BUY, partnerOf, type EnvKey } from '@/lib/people-types';
import { notifyEnv, notifyPerson } from '@/lib/push';
import { getSupabaseAdmin } from '@/lib/supabase';

/** How an item is stored. */
export interface StoredItem {
  text: string;
  added: string;
  list: string;
  /** Who added it. Missing for items from before this was kept. */
  added_by?: EnvKey;
  ticked?: boolean;
  ticked_by?: EnvKey;
  ticked_at?: string;
  /** Whoever added it knows it was bought. */
  told?: boolean;
}

/** Long enough to take back a mistaken tick, and to tell about several at once. */
const WAIT_MS = 30_000;
const MAX_NAMED = 5;

export interface Bought {
  item: StoredItem;
  /** Whose lists it is stored with. */
  owner: EnvKey;
  by: EnvKey;
}

/** Whose lists a key belongs to. Old shared items have no name in theirs. */
const ownerOf = (key: string): EnvKey => {
  const parts = key.split(':');
  return parts.length > 2 ? parts[1] : 'mine';
};

/** Who bought an item that is being removed or unticked, if whoever added it should hear. */
export function boughtBy(key: string, item: StoredItem, me: EnvKey, isBought: boolean): Bought[] {
  const by = item.ticked ? item.ticked_by : isBought ? me : undefined;
  if (!by || !item.added_by || item.added_by === by || item.told) return [];
  return [{ item, owner: ownerOf(key), by }];
}

/** Tells whoever added each item that someone else bought it. Never throws. */
export async function tellBought(bought: Bought[], origin: string): Promise<void> {
  try {
    if (bought.length === 0) return;
    const people = await readPeople();
    const groups = new Map<string, Bought[]>();
    for (const one of bought) {
      const group = [one.item.added_by, one.by, one.owner, one.item.list].join('|');
      groups.set(group, [...(groups.get(group) ?? []), one]);
    }
    await Promise.all(
      [...groups.values()].map(async (group) => {
        const { item, owner, by } = group[0];
        const to = item.added_by as EnvKey;
        const person = people.find((other) => other.id === to);
        // The list as they see it. A shared one also shows with their own.
        const isTheirs = item.list === HOME_TO_BUY || owner === to || partnerOf(owner) === to;
        const env = isTheirs ? to : owner;
        if (people.length > 0 && (!person || !canOpen(person, env, people))) return;
        const texts = group.map((one) => one.item.text);
        const more = texts.length - MAX_NAMED;
        const named = more > 0 ? [...texts.slice(0, MAX_NAMED), `${more} more`] : texts;
        const last = named[named.length - 1];
        const things = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${last}` : last;
        const message = {
          title: 'To Buy',
          body: `Good news—${listName(by, people)} bought the ${things} you added.`,
          url: `/?list=${env}&tab=shop&shop=${item.list}`,
        };
        await (people.length > 0
          ? Promise.all([
              notifyPerson(to, env, message, origin),
              saveToInbox([to], {
                kind: 'bought',
                title: message.body,
                body: message.title,
                url: message.url,
                about: { list: env },
              }),
            ])
          : notifyEnv(to, message, origin));
      })
    );
  } catch (err) {
    console.error('Could not tell who added what was bought', err);
  }
}

/** Marks an item as told, unless it was removed, changed or told about meanwhile. */
async function claim(key: string, value: string, item: StoredItem): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .update({ value: JSON.stringify({ ...item, told: true }) })
    .eq('key', key)
    .eq('value', value)
    .select('key');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/**
 * Tells about what someone ticked, once they have stopped ticking for a moment.
 * Each change to their ticks calls this, and only the last one finds nothing newer.
 */
export async function tellTicked(by: EnvKey, origin: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .select('key, value')
      .like('key', 'shop:%');
    if (error) throw new Error(error.message);
    const waiting = (data ?? [])
      .map((row) => ({
        key: row.key as string,
        value: row.value as string,
        item: JSON.parse(row.value) as StoredItem,
      }))
      .filter(
        ({ key, item }) =>
          item.ticked && item.ticked_by === by && boughtBy(key, item, by, true).length > 0
      );
    const newest = Math.max(0, ...waiting.map(({ item }) => Date.parse(item.ticked_at ?? '') || 0));
    if (Date.now() - newest < WAIT_MS - 1000) return;
    const claimed = await Promise.all(
      waiting.map(async ({ key, value, item }) =>
        (await claim(key, value, item)) ? boughtBy(key, item, by, true) : []
      )
    );
    await tellBought(claimed.flat(), origin);
  } catch (err) {
    console.error('Could not tell who added what was bought', err);
  }
}
